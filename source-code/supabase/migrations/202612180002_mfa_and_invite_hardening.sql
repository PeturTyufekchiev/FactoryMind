-- 1. Two-factor sign-in is enforced by the server, not only by the code screen.
-- 2. An invitation needs the factory code as well as the email address, because
--    sign-up does not prove that the address belongs to the person.
-- Publish the matching site build first: older builds load data before the code.
begin;

-- True unless the profile has two-factor sign-in on and this session has not
-- been confirmed with a code.
create function private.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or not exists(select 1 from auth.mfa_factors f
                    where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function private.mfa_ok() from public, anon;
grant execute on function private.mfa_ok() to authenticated;

create or replace function private.is_platform_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.mfa_ok()
     and exists(select 1 from public.platform_owners where user_id = auth.uid());
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.mfa_ok()
     and exists(select 1 from public.profiles where id = auth.uid() and role = 'administrator');
$$;

-- Every company policy and company RPC decides access through this function.
create or replace function private.business_role(w uuid) returns text
language sql stable security definer set search_path = '' as $$
  select r.role from (
    select m.role from public.business_members m
    where m.workspace_id = w and m.user_id = auth.uid()
    union all
    select a.role from public.business_portfolio_access a
    join public.business_workspaces b on b.owner_id = a.owner_id
    where b.id = w and a.viewer_id = auth.uid()
  ) r
  where private.mfa_ok() and exists (
    select 1 from public.business_workspaces b
    where b.id = w and b.approval_status = 'approved'
  )
  order by case r.role when 'administrator' then 3 when 'editor' then 2 else 1 end desc
  limit 1;
$$;

-- Personal rows are matched by owner, not by company role.
create policy profiles_mfa on public.profiles as restrictive
  for all to authenticated using ((select private.mfa_ok()));
create policy scenarios_mfa on public.simulation_scenarios as restrictive
  for all to authenticated using ((select private.mfa_ok()));
create policy datasets_mfa on public.datasets as restrictive
  for all to authenticated using ((select private.mfa_ok()));
create policy factories_mfa on public.factories as restrictive
  for all to authenticated using ((select private.mfa_ok()));
create policy portfolio_mfa on public.business_portfolio_access as restrictive
  for all to authenticated using ((select private.mfa_ok()));
create policy notification_reads_mfa on public.notification_reads as restrictive
  for all to authenticated using ((select private.mfa_ok()));

create or replace function public.delete_my_account(p_confirmation text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid:=auth.uid(); email_value text; w uuid;
begin
 if not private.mfa_ok() then raise exception 'Two-factor code required' using errcode='42501';end if;
 select email into email_value from auth.users where id=u;
 if u is null or p_confirmation is distinct from email_value then raise exception 'Confirmation mismatch' using errcode='42501';end if;
 for w in select id from public.business_workspaces where owner_id=u loop perform private.purge_business(w);end loop;
 update public.business_branding set updated_by=null where updated_by=u;
 delete from public.business_invites where invited_by=u or email=lower(email_value);
 delete from public.business_portfolio_access where owner_id=u or viewer_id=u;
 delete from public.simulation_scenarios where owner_id=u;
 delete from public.production_shifts where dataset_id in (select id from public.datasets where imported_by=u);
 delete from public.downtime_events where dataset_id in (select id from public.datasets where imported_by=u);
 delete from public.datasets where imported_by=u;
 delete from public.financial_parameters where factory_id in (select id from public.factories where owner_id=u);
 delete from public.machines where line_id in (select l.id from public.production_lines l join public.factories f on f.id=l.factory_id where f.owner_id=u);
 delete from public.production_lines where factory_id in (select id from public.factories where owner_id=u);
 delete from public.factories where owner_id=u;
 delete from public.audit_events where actor_id=u;
 delete from auth.users where id=u;
end;$$;

-- Registering first with an invited address no longer grants the role.
-- The trigger stays and does nothing: auth.users belongs to Supabase, not to us.
create or replace function private.join_pending_businesses() returns trigger
language plpgsql security definer set search_path = '' as $$ begin return new; end $$;

create or replace function public.add_business_member(p_workspace uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare target uuid; address text:=lower(trim(p_email));
begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 -- Printable ASCII only: a Cyrillic "а" must not pass for a Latin one.
 if p_role not in ('administrator','editor','operator') or length(address)>254 or address ~ '[^\x20-\x7e]' or address !~ '^[^ @]+@[^ @]+\.[^ @]+$' then raise exception 'Invalid email or role'; end if;
 -- Added at once only when an approved company already works with this profile.
 select u.id into target from auth.users u where lower(u.email)=address and u.email_confirmed_at is not null
  and (exists(select 1 from public.business_members m join public.business_workspaces b on b.id=m.workspace_id where m.user_id=u.id and b.approval_status='approved')
   or exists(select 1 from public.business_portfolio_access a where a.viewer_id=u.id));
 if target is not null then
  insert into public.business_members values(p_workspace,target,p_role) on conflict do nothing;
 else
  insert into public.business_invites(workspace_id,email,role,invited_by) values(p_workspace,address,p_role,auth.uid()) on conflict(workspace_id,email) do update set role=excluded.role,invited_by=excluded.invited_by;
 end if;
 insert into public.audit_events(actor_id,action,entity_id,details) values(auth.uid(),'business_member_added',p_workspace,jsonb_build_object('role',p_role,'pending',target is null));
 return case when target is null then 'pending_registration' else 'member_added' end;
end $$;

create or replace function public.request_business_join(p_workspace uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare address text; invited_role text;
begin
 select lower(email) into address from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if address is null or not private.mfa_ok() then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 if address ~ '[^\x20-\x7e]' then raise exception 'Invalid email'; end if;
 if not exists(select 1 from public.business_workspaces where id=p_workspace) then raise exception 'Invalid factory code'; end if;
 if private.business_member(p_workspace) then return 'approved'; end if;
 delete from public.business_invites where workspace_id=p_workspace and email=address returning role into invited_role;
 if invited_role is not null then
  insert into public.business_members(workspace_id,user_id,role) values(p_workspace,auth.uid(),invited_role) on conflict do nothing;
  update public.business_join_requests set status='approved' where workspace_id=p_workspace and user_id=auth.uid();
  return 'approved';
 end if;
 insert into public.business_join_requests(workspace_id,user_id) values(p_workspace,auth.uid()) on conflict do nothing;
 return (select status from public.business_join_requests where workspace_id=p_workspace and user_id=auth.uid());
end $$;

commit;
