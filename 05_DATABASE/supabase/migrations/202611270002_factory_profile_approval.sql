begin;

create function private.factory_about_valid(p jsonb) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(p)='object' and
  jsonb_typeof(p->'description')='string' and length(trim(p->>'description'))<=800 and
  jsonb_typeof(p->'unit')='string' and length(p->>'unit')<=40 and
  jsonb_typeof(p->'goal')='string' and length(p->>'goal')<=300 and
  jsonb_typeof(p->'quality')='string' and length(p->>'quality')<=300 and
  jsonb_typeof(p->'notes')='string' and length(p->>'notes')<=800 and
  p - array['description','unit','goal','quality','notes']='{}'::jsonb,false)
$$;
revoke all on function private.factory_about_valid(jsonb) from public;
alter table public.business_workspaces add constraint workspace_about_valid
 check (not(profile?'about') or private.factory_about_valid(profile->'about'));

create table public.factory_profile_proposals(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 author_id uuid references auth.users(id) on delete set null,
 original jsonb not null,
 proposed jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','declined')),
 created_at timestamptz not null default now()
);
create unique index factory_profile_one_pending on public.factory_profile_proposals(workspace_id,author_id) where status='pending';
alter table public.factory_profile_proposals enable row level security;
revoke all on public.factory_profile_proposals from public,anon,authenticated;
grant select on public.factory_profile_proposals to authenticated;
create policy read_factory_profile_proposals on public.factory_profile_proposals for select to authenticated
 using (private.business_member(workspace_id,true) or (author_id=auth.uid() and private.business_member(workspace_id)));

create function private.factory_profile_text(p jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('name',p->'name','product',p->'product','sector',p->'sector','lineName',p->'lineName','about',p->'about')
$$;
revoke all on function private.factory_profile_text(jsonb) from public;

create function public.submit_factory_profile(p_workspace uuid,p_details jsonb,p_revision integer) returns text
language plpgsql security definer set search_path='' as $$
declare actor_role text; w public.business_workspaces%rowtype; snapshot jsonb;
begin
 select * into w from public.business_workspaces where id=p_workspace for update;
 actor_role:=private.business_role(p_workspace);
 if actor_role is null or actor_role not in ('editor','administrator') then
  raise exception 'Factory editor required' using errcode='42501';
 end if;
 if w.revision is distinct from p_revision then raise exception 'Profile changed. Reload before submitting.' using errcode='40001'; end if;
 if not coalesce(jsonb_typeof(p_details)='object'
   and jsonb_typeof(p_details->'name')='string' and length(trim(p_details->>'name')) between 1 and 200
   and jsonb_typeof(p_details->'product')='string' and length(trim(p_details->>'product')) between 1 and 100
   and jsonb_typeof(p_details->'sector')='string' and length(trim(p_details->>'sector')) between 1 and 100
   and jsonb_typeof(p_details->'lineName')='string' and length(trim(p_details->>'lineName')) between 1 and 100
   and private.factory_about_valid(p_details->'about')
   and p_details-array['name','product','sector','lineName','about']='{}'::jsonb,false) then
  raise exception 'Invalid factory profile fields';
 end if;
 snapshot:=private.factory_profile_text(w.profile);
 if actor_role='editor' then
  if p_details->'name' is distinct from snapshot->'name' then raise exception 'Only an administrator can rename the factory'; end if;
  insert into public.factory_profile_proposals(workspace_id,author_id,original,proposed)
  values(p_workspace,auth.uid(),snapshot,p_details)
  on conflict(workspace_id,author_id) where status='pending'
  do update set original=excluded.original,proposed=excluded.proposed,created_at=now();
  return 'pending';
 end if;
 update public.business_workspaces set profile=profile||p_details,revision=revision+1,updated_at=now() where id=p_workspace;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'factory_profile_updated',p_workspace);
 return 'saved';
end $$;

create function public.review_factory_profile(p_workspace uuid,p_proposal uuid,p_approve boolean) returns void
language plpgsql security definer set search_path='' as $$
declare proposal public.factory_profile_proposals%rowtype; w public.business_workspaces%rowtype;
begin
 select * into w from public.business_workspaces where id=p_workspace for update;
 if not private.business_member(p_workspace,true) then raise exception 'Factory administrator required' using errcode='42501'; end if;
 if p_approve is null then raise exception 'Invalid decision'; end if;
 select * into proposal from public.factory_profile_proposals where id=p_proposal and workspace_id=p_workspace and status='pending' for update;
 if not found then raise exception 'Pending proposal not found'; end if;
 if p_approve then
  if private.factory_profile_text(w.profile) is distinct from proposal.original then
   raise exception 'Profile changed since submission. Decline this proposal and request a new one.' using errcode='40001';
  end if;
  update public.business_workspaces set profile=profile||proposal.proposed,revision=revision+1,updated_at=now() where id=p_workspace;
 end if;
 update public.factory_profile_proposals set status=case when p_approve then 'approved' else 'declined' end where id=p_proposal;
 insert into public.audit_events(actor_id,action,entity_id,details)
 values(auth.uid(),'factory_profile_reviewed',p_workspace,jsonb_build_object('proposal',p_proposal,'approved',p_approve));
end $$;
revoke all on function public.submit_factory_profile(uuid,jsonb,integer),public.review_factory_profile(uuid,uuid,boolean) from public,anon;
grant execute on function public.submit_factory_profile(uuid,jsonb,integer),public.review_factory_profile(uuid,uuid,boolean) to authenticated;

create or replace function public.save_business(p_workspace uuid,p_profile jsonb,p_revision integer,p_csv_files jsonb default null) returns integer language plpgsql security definer set search_path='' as $$
 declare rev integer; actor_role text; previous jsonb; original_layout jsonb;
 begin
 actor_role:=private.business_role(p_workspace);
 if actor_role is null or actor_role not in ('administrator','editor') then raise exception 'Business editor required' using errcode='42501'; end if;
 if not private.business_profile_valid(p_profile) then raise exception 'Invalid factory profile'; end if;
 select profile into previous from public.business_workspaces where id=p_workspace;
 if actor_role='editor' then
  if p_csv_files is not null or (p_profile-array['layout','productVisual','baseline','initialLayout']) is distinct from (previous-array['layout','productVisual','baseline','initialLayout']) then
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
commit;
