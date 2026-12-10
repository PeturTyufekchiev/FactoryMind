-- Company baseline (set by administrators, proposed by editors, with history)
-- and a notice for members whose role changed.
begin;

-- ---------------------------------------------------------------- helpers
create function private.json_number_between(v jsonb, lo numeric, hi numeric) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='number' then (v::text)::numeric between lo and hi else false end
$$;

-- The new baseline may change only numbers: shift length, scrap, seed and each
-- station's rate, buffer, MTBF and repair time. Stations, their order, layout,
-- conveyors and equipment stay as they are; no planned demo breakdown.
create function private.baseline_numbers_only(old_b jsonb, new_b jsonb) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(
  jsonb_typeof(new_b)='object'
  and jsonb_typeof(new_b->'machines')='array'
  and jsonb_typeof(old_b->'machines')='array'
  and jsonb_array_length(new_b->'machines')=jsonb_array_length(old_b->'machines')
  and (new_b - array['machines','durationMinutes','scrapRate','seed'])
      = (old_b - array['machines','durationMinutes','scrapRate','seed','scenarioBreakdown'])
  and private.json_number_between(new_b->'durationMinutes',1,1440)
  and private.json_number_between(new_b->'scrapRate',0,1)
  and private.json_number_between(new_b->'seed',0,4294967295)
  and not exists(
   select 1
   from jsonb_array_elements(old_b->'machines') with ordinality o(m,i)
   join jsonb_array_elements(new_b->'machines') with ordinality n(m,i) using(i)
   where (n.m - array['rate','buffer','mtbfMinutes','repairMinutes'])
         is distinct from (o.m - array['rate','buffer','mtbfMinutes','repairMinutes'])
    or not private.json_number_between(n.m->'rate',0,100000)
    or not private.json_number_between(n.m->'buffer',0,1000000)
    or not private.json_number_between(n.m->'mtbfMinutes',0,1000000)
    or not private.json_number_between(n.m->'repairMinutes',0,100000)
  ), false)
$$;
revoke all on function private.json_number_between(jsonb,numeric,numeric),
 private.baseline_numbers_only(jsonb,jsonb) from public;

-- ---------------------------------------------------------------- tables
create table public.company_baseline_history(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 baseline jsonb not null,
 previous jsonb not null,
 source text not null check(source in ('lab','settings','proposal')),
 changed_by uuid references auth.users(id) on delete set null,
 proposal_id uuid,
 created_at timestamptz not null default now()
);
create index company_baseline_history_workspace on public.company_baseline_history(workspace_id,created_at desc);

create table public.company_baseline_proposals(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 author_id uuid references auth.users(id) on delete set null,
 original jsonb not null,
 proposed jsonb not null,
 note text not null default '' check(length(note)<=300),
 status text not null default 'pending' check(status in ('pending','approved','declined')),
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create unique index company_baseline_one_pending on public.company_baseline_proposals(workspace_id,author_id) where status='pending';

create table public.role_change_notices(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 old_role text not null,
 new_role text not null,
 changed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 seen_at timestamptz
);
create unique index role_change_one_unseen on public.role_change_notices(workspace_id,user_id) where seen_at is null;

-- Reached only through the functions below.
alter table public.company_baseline_history enable row level security;
alter table public.company_baseline_proposals enable row level security;
alter table public.role_change_notices enable row level security;
revoke all on public.company_baseline_history, public.company_baseline_proposals,
 public.role_change_notices from public, anon, authenticated;

-- ---------------------------------------------------------------- baseline
create function public.set_company_baseline(p_workspace uuid,p_baseline jsonb,p_revision integer,p_source text) returns integer
language plpgsql security definer set search_path='' as $$
declare w public.business_workspaces%rowtype; next_profile jsonb; rev integer;
begin
 select * into w from public.business_workspaces where id=p_workspace for update;
 if not found or not private.business_member(p_workspace,true) then
  raise exception 'Business administrator required' using errcode='42501';
 end if;
 if p_source is null or p_source not in ('lab','settings') then raise exception 'Invalid source'; end if;
 if w.revision is distinct from p_revision then
  raise exception 'Configuration changed; reload before saving' using errcode='40001';
 end if;
 if not private.baseline_numbers_only(w.profile->'baseline',p_baseline) then
  raise exception 'Only the baseline numbers may change';
 end if;
 next_profile:=jsonb_set(w.profile,'{baseline}',p_baseline);
 if not private.business_profile_valid(next_profile) then raise exception 'Invalid factory profile'; end if;
 update public.business_workspaces set profile=next_profile,revision=revision+1,updated_at=now()
 where id=p_workspace returning revision into rev;
 insert into public.company_baseline_history(workspace_id,baseline,previous,source,changed_by)
 values(p_workspace,p_baseline,w.profile->'baseline',p_source,auth.uid());
 insert into public.audit_events(actor_id,action,entity_id,details)
 values(auth.uid(),'company_baseline_set',p_workspace,jsonb_build_object('source',p_source));
 return rev;
end $$;

create function public.submit_company_baseline(p_workspace uuid,p_baseline jsonb,p_revision integer,p_note text) returns text
language plpgsql security definer set search_path='' as $$
declare w public.business_workspaces%rowtype;
begin
 select * into w from public.business_workspaces where id=p_workspace;
 if not found or private.business_role(p_workspace) is distinct from 'editor' then
  raise exception 'Factory editor required' using errcode='42501';
 end if;
 if w.revision is distinct from p_revision then
  raise exception 'Profile changed. Reload before submitting.' using errcode='40001';
 end if;
 if not private.baseline_numbers_only(w.profile->'baseline',p_baseline) then
  raise exception 'Only the baseline numbers may change';
 end if;
 insert into public.company_baseline_proposals(workspace_id,author_id,original,proposed,note)
 values(p_workspace,auth.uid(),w.profile->'baseline',p_baseline,left(coalesce(trim(p_note),''),300))
 on conflict(workspace_id,author_id) where status='pending'
 do update set original=excluded.original,proposed=excluded.proposed,note=excluded.note,created_at=now();
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'company_baseline_proposed',p_workspace);
 return 'pending';
end $$;

create function public.review_company_baseline(p_workspace uuid,p_proposal uuid,p_approve boolean) returns void
language plpgsql security definer set search_path='' as $$
declare w public.business_workspaces%rowtype; proposal public.company_baseline_proposals%rowtype; next_profile jsonb;
begin
 select * into w from public.business_workspaces where id=p_workspace for update;
 if not found or not private.business_member(p_workspace,true) then
  raise exception 'Factory administrator required' using errcode='42501';
 end if;
 if p_approve is null then raise exception 'Invalid decision'; end if;
 select * into proposal from public.company_baseline_proposals
 where id=p_proposal and workspace_id=p_workspace and status='pending' for update;
 if not found then raise exception 'Pending proposal not found'; end if;
 if p_approve then
  if w.profile->'baseline' is distinct from proposal.original then
   raise exception 'Baseline changed since submission. Decline this proposal and ask for a new one.' using errcode='40001';
  end if;
  next_profile:=jsonb_set(w.profile,'{baseline}',proposal.proposed);
  if not private.business_profile_valid(next_profile) then raise exception 'Invalid factory profile'; end if;
  update public.business_workspaces set profile=next_profile,revision=revision+1,updated_at=now() where id=p_workspace;
  insert into public.company_baseline_history(workspace_id,baseline,previous,source,changed_by,proposal_id)
  values(p_workspace,proposal.proposed,proposal.original,'proposal',auth.uid(),proposal.id);
 end if;
 update public.company_baseline_proposals
 set status=case when p_approve then 'approved' else 'declined' end,reviewed_by=auth.uid(),reviewed_at=now()
 where id=p_proposal;
 insert into public.audit_events(actor_id,action,entity_id,details)
 values(auth.uid(),'company_baseline_reviewed',p_workspace,jsonb_build_object('proposal',p_proposal,'approved',p_approve));
end $$;

create function public.list_company_baseline_history(p_workspace uuid)
returns table(id uuid,baseline jsonb,previous jsonb,source text,changed_by_name text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.business_member(p_workspace) then raise exception 'Business member required' using errcode='42501'; end if;
 return query
 select h.id,h.baseline,h.previous,h.source,coalesce(p.display_name,''),h.created_at
 from public.company_baseline_history h left join public.profiles p on p.id=h.changed_by
 where h.workspace_id=p_workspace order by h.created_at desc limit 100;
end $$;

create function public.list_company_baseline_proposals(p_workspace uuid)
returns table(id uuid,original jsonb,proposed jsonb,note text,author_name text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 return query
 select c.id,c.original,c.proposed,c.note,coalesce(p.display_name,''),c.created_at
 from public.company_baseline_proposals c left join public.profiles p on p.id=c.author_id
 where c.workspace_id=p_workspace and c.status='pending' order by c.created_at;
end $$;

-- ---------------------------------------------------------------- role notices
-- Any role change of a direct member leaves one unseen notice. If the role
-- changes again before the member signs in, the notice keeps the role they
-- last saw; changed back to it, the notice disappears.
create function private.note_role_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare existing public.role_change_notices%rowtype;
begin
 select * into existing from public.role_change_notices
 where workspace_id=new.workspace_id and user_id=new.user_id and seen_at is null for update;
 if found then
  if existing.old_role=new.role then
   delete from public.role_change_notices where id=existing.id;
  else
   update public.role_change_notices set new_role=new.role,changed_by=auth.uid(),created_at=now() where id=existing.id;
  end if;
 else
  insert into public.role_change_notices(workspace_id,user_id,old_role,new_role,changed_by)
  values(new.workspace_id,new.user_id,old.role,new.role,auth.uid());
 end if;
 return new;
end $$;
revoke all on function private.note_role_change() from public;
create trigger business_member_role_notice after update of role on public.business_members
 for each row when (old.role is distinct from new.role) execute function private.note_role_change();

create function public.my_role_notices()
returns table(id uuid,workspace_id uuid,workspace_name text,old_role text,new_role text,changed_by_name text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.workspace_id,coalesce(w.profile->>'name',''),n.old_role,n.new_role,coalesce(p.display_name,''),n.created_at
 from public.role_change_notices n
 join public.business_workspaces w on w.id=n.workspace_id
 left join public.profiles p on p.id=n.changed_by
 where n.user_id=auth.uid() and n.seen_at is null
 order by n.created_at
$$;

create function public.acknowledge_role_notice(p_notice uuid) returns void
language sql security definer set search_path='' as $$
 update public.role_change_notices set seen_at=now() where id=p_notice and user_id=auth.uid() and seen_at is null
$$;

revoke all on function
 public.set_company_baseline(uuid,jsonb,integer,text),
 public.submit_company_baseline(uuid,jsonb,integer,text),
 public.review_company_baseline(uuid,uuid,boolean),
 public.list_company_baseline_history(uuid),
 public.list_company_baseline_proposals(uuid),
 public.my_role_notices(),
 public.acknowledge_role_notice(uuid)
from public, anon;
grant execute on function
 public.set_company_baseline(uuid,jsonb,integer,text),
 public.submit_company_baseline(uuid,jsonb,integer,text),
 public.review_company_baseline(uuid,uuid,boolean),
 public.list_company_baseline_history(uuid),
 public.list_company_baseline_proposals(uuid),
 public.my_role_notices(),
 public.acknowledge_role_notice(uuid)
to authenticated;

commit;
