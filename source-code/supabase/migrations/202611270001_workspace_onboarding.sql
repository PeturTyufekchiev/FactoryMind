begin;

create table public.business_join_requests (
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','approved','declined')),
 created_at timestamptz not null default now(),
 primary key(workspace_id,user_id)
);
alter table public.business_join_requests enable row level security;
revoke all on public.business_join_requests from public,anon,authenticated;

create function public.create_owned_workspace(p_profile jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); w uuid;
begin
 if actor is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if not coalesce(private.business_profile_valid(p_profile),false)
    or length(trim(coalesce(p_profile->>'name',''))) not between 1 and 200
    or p_profile#>>'{source,kind}' is distinct from 'user'
    or p_profile->>'id' is distinct from 'firm-'||replace(actor::text,'-','') then
  raise exception 'Invalid initial workspace';
 end if;
 select id into w from public.business_workspaces where owner_id=actor and slug=p_profile->>'id';
 if w is not null then return w; end if;
 insert into public.business_workspaces(slug,profile,csv_files,owner_id)
 values(p_profile->>'id',p_profile,'{}',actor) returning id into w;
 insert into public.business_members(workspace_id,user_id,role) values(w,actor,'administrator');
 insert into public.audit_events(actor_id,action,entity_id) values(actor,'business_created',w);
 return w;
end $$;

create function public.request_business_join(p_workspace uuid) returns text
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 if not exists(select 1 from public.business_workspaces where id=p_workspace) then raise exception 'Invalid factory code'; end if;
 if private.business_member(p_workspace) then return 'approved'; end if;
 insert into public.business_join_requests(workspace_id,user_id) values(p_workspace,auth.uid()) on conflict do nothing;
 return (select status from public.business_join_requests where workspace_id=p_workspace and user_id=auth.uid());
end $$;

create function public.list_business_join_requests(p_workspace uuid)
returns table(user_id uuid,display_name text,email text)
language sql stable security definer set search_path='' as $$
 select q.user_id,p.display_name,u.email::text from public.business_join_requests q
 join auth.users u on u.id=q.user_id left join public.profiles p on p.id=q.user_id
 where q.workspace_id=p_workspace and q.status='pending' and private.business_member(p_workspace,true)
 order by q.created_at
$$;

create function public.review_business_join_request(p_workspace uuid,p_user uuid,p_approve boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 if p_approve is null then raise exception 'Invalid decision'; end if;
 update public.business_join_requests set status=case when p_approve then 'approved' else 'declined' end
 where workspace_id=p_workspace and user_id=p_user and status='pending';
 if not found then raise exception 'Pending request not found'; end if;
 if p_approve then
  insert into public.business_members(workspace_id,user_id,role) values(p_workspace,p_user,'operator') on conflict do nothing;
 end if;
 insert into public.audit_events(actor_id,action,entity_id,details)
 values(auth.uid(),'business_join_reviewed',p_workspace,jsonb_build_object('user_id',p_user,'approved',p_approve));
end $$;

create function public.set_business_member_role(p_workspace uuid,p_user uuid,p_role text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 if p_role is null or p_role not in ('operator','editor','administrator') then raise exception 'Invalid role'; end if;
 if p_user=auth.uid() or exists(select 1 from public.business_workspaces where id=p_workspace and owner_id=p_user) then
  raise exception 'Cannot change own role or the workspace owner' using errcode='42501';
 end if;
 if exists(select 1 from public.business_portfolio_access a join public.business_workspaces b on b.owner_id=a.owner_id where b.id=p_workspace and a.viewer_id=p_user) then
  raise exception 'Portfolio roles are managed separately' using errcode='42501';
 end if;
 update public.business_members set role=p_role where workspace_id=p_workspace and user_id=p_user;
 if not found then raise exception 'Direct member not found'; end if;
 insert into public.audit_events(actor_id,action,entity_id,details)
 values(auth.uid(),'business_member_role_changed',p_workspace,jsonb_build_object('user_id',p_user,'role',p_role));
end $$;

revoke all on function public.create_owned_workspace(jsonb), public.request_business_join(uuid),
 public.list_business_join_requests(uuid),public.review_business_join_request(uuid,uuid,boolean),
 public.set_business_member_role(uuid,uuid,text) from public,anon;
grant execute on function public.create_owned_workspace(jsonb), public.request_business_join(uuid),
 public.list_business_join_requests(uuid),public.review_business_join_request(uuid,uuid,boolean),
 public.set_business_member_role(uuid,uuid,text) to authenticated;
create or replace function public.add_business_member(p_workspace uuid,p_email text,p_role text) returns text language plpgsql security definer set search_path='' as $$
 declare target uuid; address text:=lower(trim(p_email));
 begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 if p_role not in ('administrator','editor','operator') or length(address)>254 or address !~ '^[^ @]+@[^ @]+\.[^ @]+$' then raise exception 'Invalid email or role'; end if;
 select id into target from auth.users where lower(email)=address and email_confirmed_at is not null;
 if target is not null then
  insert into public.business_members values(p_workspace,target,p_role) on conflict do nothing;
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
 delete from public.business_invites where email=lower(new.email);
 return new;
 end;
$$;
commit;
