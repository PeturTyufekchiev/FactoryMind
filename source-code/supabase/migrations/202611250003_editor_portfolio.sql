-- Editor can change the simulation layout, never datasets, financial data or membership.
-- Portfolio access follows an explicitly assigned owner, not every business in the project.
begin;
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('operator','editor','administrator'));
alter table public.business_members drop constraint business_members_role_check;
alter table public.business_members add constraint business_members_role_check check(role in ('operator','editor','administrator'));
alter table public.business_invites drop constraint business_invites_role_check;
alter table public.business_invites add constraint business_invites_role_check check(role in ('operator','editor','administrator'));
create table public.business_portfolio_access(
 owner_id uuid not null references public.profiles(id),
 viewer_id uuid not null references public.profiles(id),
 role text not null check(role in ('administrator','operator')),
 primary key(owner_id,viewer_id)
);
alter table public.business_portfolio_access enable row level security;
revoke all on public.business_portfolio_access from anon,authenticated;
grant select on public.business_portfolio_access to authenticated;
create policy portfolio_self_read on public.business_portfolio_access for select to authenticated using(viewer_id=auth.uid());
create function private.business_role(w uuid) returns text language sql stable security definer set search_path='' as $$
 select r.role from (
  select m.role from public.business_members m where m.workspace_id=w and m.user_id=auth.uid()
  union all
  select a.role from public.business_portfolio_access a join public.business_workspaces b on b.owner_id=a.owner_id where b.id=w and a.viewer_id=auth.uid()
 ) r order by case r.role when 'administrator' then 3 when 'editor' then 2 else 1 end desc limit 1;
$$;
revoke all on function private.business_role(uuid) from public;
grant execute on function private.business_role(uuid) to authenticated;
create or replace function private.business_member(w uuid,admin_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(case when admin_only then private.business_role(w)='administrator' else private.business_role(w) is not null end,false);
$$;
create function public.my_business_access() returns table(workspace_id uuid,role text) language sql stable security definer set search_path='' as $$
 select b.id,private.business_role(b.id) from public.business_workspaces b where private.business_role(b.id) is not null;
$$;
revoke all on function public.my_business_access() from public;
grant execute on function public.my_business_access() to authenticated;
create function public.can_create_business() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(private.is_admin() and (
 exists(select 1 from public.business_portfolio_access where viewer_id=auth.uid() and role='administrator')
 or not exists(select 1 from public.business_members where user_id=auth.uid())
 ),false);
$$;
revoke all on function public.can_create_business() from public;
grant execute on function public.can_create_business() to authenticated;
create or replace function public.create_business(p_profile jsonb,p_csv_files jsonb default '{}') returns uuid language plpgsql security definer set search_path='' as $$
 declare w uuid;
 begin
 if auth.uid() is null or not public.can_create_business() then raise exception 'Portfolio administrator required' using errcode='42501'; end if;
 if not private.business_profile_valid(p_profile) then raise exception 'Invalid factory profile'; end if;
 insert into public.business_workspaces(slug,profile,csv_files,owner_id) values(p_profile->>'id',p_profile,p_csv_files,auth.uid()) returning id into w;
 insert into public.business_members values(w,auth.uid(),'administrator');
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'business_created',w);
 return w;
 end;
$$;
create or replace function public.save_business(p_workspace uuid,p_profile jsonb,p_revision integer,p_csv_files jsonb default null) returns integer language plpgsql security definer set search_path='' as $$
 declare rev integer; actor_role text; previous jsonb; original_layout jsonb;
 begin
 actor_role:=private.business_role(p_workspace);
 if actor_role is null or actor_role not in ('administrator','editor') then raise exception 'Business editor required' using errcode='42501'; end if;
 if not private.business_profile_valid(p_profile) then raise exception 'Invalid factory profile'; end if;
 select profile into previous from public.business_workspaces where id=p_workspace;
 if actor_role='editor' then
  if p_csv_files is not null or (p_profile-array['layout','lineName','product','productVisual','baseline','initialLayout']) is distinct from (previous-array['layout','lineName','product','productVisual','baseline','initialLayout']) then
   raise exception 'Editors may only change the line layout and simulation configuration' using errcode='42501';
  end if;
  if p_profile#>>'{baseline,factoryId}' is distinct from p_profile->>'id' then raise exception 'Factory identity mismatch'; end if;
  original_layout:=coalesce(previous->'initialLayout',jsonb_build_object('layout',coalesce(previous->>'layout','linear'),'lineName',previous->'lineName','product',previous->'product','productVisual',previous->'productVisual','machines',previous#>'{baseline,machines}'));
  if (previous?'initialLayout' and p_profile->'initialLayout' is distinct from original_layout) or (p_profile?'initialLayout' and p_profile->'initialLayout' is distinct from original_layout) then
   raise exception 'Editor cannot rewrite the original layout snapshot' using errcode='42501';
  end if;
 end if;
 update public.business_workspaces set profile=p_profile,csv_files=coalesce(p_csv_files,csv_files),revision=revision+1,updated_at=now()
 where id=p_workspace and slug=p_profile->>'id' and revision=p_revision returning revision into rev;
 if rev is null then raise exception 'Configuration changed; reload before saving' using errcode='40001'; end if;
 insert into public.audit_events(actor_id,action,entity_id,details) values(auth.uid(),'business_updated',p_workspace,jsonb_build_object('role',actor_role));
 return rev;
 end;
$$;
create or replace function public.add_business_member(p_workspace uuid,p_email text,p_role text) returns text language plpgsql security definer set search_path='' as $$
 declare target uuid; address text:=lower(trim(p_email));
 begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 if p_role not in ('administrator','editor','operator') or length(address)>254 or address !~ '^[^ @]+@[^ @]+\.[^ @]+$' then raise exception 'Invalid email or role'; end if;
 select id into target from auth.users where lower(email)=address and email_confirmed_at is not null;
 if target is not null then
  insert into public.business_members values(p_workspace,target,p_role) on conflict do nothing;
  if p_role='administrator' then update public.profiles set role='administrator' where id=target;
  elsif p_role='editor' then update public.profiles set role='editor' where id=target and role='operator'; end if;
 else
  insert into public.business_invites(workspace_id,email,role,invited_by) values(p_workspace,address,p_role,auth.uid()) on conflict(workspace_id,email) do update set role=excluded.role,invited_by=excluded.invited_by;
 end if;
 insert into public.audit_events(actor_id,action,entity_id,details) values(auth.uid(),'business_member_added',p_workspace,jsonb_build_object('role',p_role,'pending',target is null));
 return case when target is null then 'pending_registration' else 'member_added' end;
 end;
$$;
create or replace function private.join_pending_businesses() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if new.email_confirmed_at is null then return new; end if;
 insert into public.business_members(workspace_id,user_id,role) select workspace_id,new.id,role from public.business_invites where email=lower(new.email) on conflict do nothing;
 if exists(select 1 from public.business_members where user_id=new.id and role='administrator') then update public.profiles set role='administrator' where id=new.id;
 elsif exists(select 1 from public.business_members where user_id=new.id and role='editor') then update public.profiles set role='editor' where id=new.id and role='operator'; end if;
 delete from public.business_invites where email=lower(new.email);
 return new;
 end;
$$;
create or replace function public.list_business_members(p_workspace uuid) returns table(user_id uuid,display_name text,role text) language sql stable security definer set search_path='' as $$
 with roles as (
  select m.user_id,m.role from public.business_members m where m.workspace_id=p_workspace
  union all
  select a.viewer_id,a.role from public.business_portfolio_access a join public.business_workspaces b on b.owner_id=a.owner_id where b.id=p_workspace
 ), ranked as (select r.user_id,max(case r.role when 'administrator' then 3 when 'editor' then 2 else 1 end) level from roles r group by r.user_id)
 select p.id,p.display_name,case ranked.level when 3 then 'administrator' when 2 then 'editor' else 'operator' end
 from ranked join public.profiles p on p.id=ranked.user_id where private.business_member(p_workspace,true);
$$;
commit;
