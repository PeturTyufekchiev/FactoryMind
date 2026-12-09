-- Platform-owner approval of new companies.
-- A company created from the sign-up flow starts as "pending": nobody, not even
-- its creator, can use its data until a platform owner approves it. Companies that
-- already exist stay approved. Companies created through the portfolio wizard by
-- an existing portfolio administrator are approved, as before.
begin;

alter table public.business_workspaces
  add column approval_status text not null default 'approved'
    check (approval_status in ('pending', 'approved', 'rejected')),
  add column approval_note text check (length(approval_note) <= 500),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column owner_notified_at timestamptz;

create index business_workspaces_pending_idx
  on public.business_workspaces(created_at)
  where approval_status = 'pending';

-- Platform owners are added by hand (SQL editor), never from the app.
create table public.platform_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_owners enable row level security;
revoke all on public.platform_owners from public, anon, authenticated;

create function private.is_platform_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.platform_owners where user_id = auth.uid());
$$;

-- Every row-level rule goes through business_role, so gating it on approval
-- hides a pending or rejected company everywhere at once.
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
  where exists (
    select 1 from public.business_workspaces b
    where b.id = w and b.approval_status = 'approved'
  )
  order by case r.role when 'administrator' then 3 when 'editor' then 2 else 1 end desc
  limit 1;
$$;

-- Sign-up companies start pending; a rejected one can be corrected and sent again.
create or replace function public.create_owned_workspace(p_profile jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); w uuid; current_status text;
begin
  if actor is null or not exists(select 1 from auth.users where id = actor and email_confirmed_at is not null) then
    raise exception 'Verified account required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 0));
  if not coalesce(private.business_profile_valid(p_profile), false)
     or length(trim(coalesce(p_profile->>'name', ''))) not between 1 and 200
     or p_profile#>>'{source,kind}' is distinct from 'user'
     or p_profile->>'id' is distinct from 'firm-' || replace(actor::text, '-', '') then
    raise exception 'Invalid initial workspace';
  end if;
  select id, approval_status into w, current_status
  from public.business_workspaces where owner_id = actor and slug = p_profile->>'id';
  if w is not null then
    if current_status = 'rejected' then
      update public.business_workspaces
      set profile = p_profile, approval_status = 'pending', approval_note = null,
          reviewed_at = null, reviewed_by = null, owner_notified_at = null, created_at = now()
      where id = w;
      insert into public.audit_events(actor_id, action, entity_id) values (actor, 'business_resubmitted', w);
    end if;
    return w;
  end if;
  insert into public.business_workspaces(slug, profile, csv_files, owner_id, approval_status)
  values (p_profile->>'id', p_profile, '{}', actor, 'pending') returning id into w;
  insert into public.business_members(workspace_id, user_id, role) values (w, actor, 'administrator');
  insert into public.audit_events(actor_id, action, entity_id) values (actor, 'business_created', w);
  return w;
end $$;

-- What the creator of a company still waiting for approval sees.
create function public.my_workspace_application()
returns table(workspace_id uuid, name text, status text, note text, submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.profile->>'name', b.approval_status, b.approval_note, b.created_at
  from public.business_workspaces b
  where b.owner_id = auth.uid() and b.approval_status <> 'approved'
  order by b.created_at desc
  limit 1;
$$;

create function public.am_platform_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_platform_owner();
$$;

-- The owner console: enough to decide on a company, none of its production data.
create function public.platform_workspaces()
returns table(
  workspace_id uuid, name text, sector text, product text, description text,
  status text, note text, owner_email text, owner_name text,
  members integer, submitted_at timestamptz, reviewed_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner required' using errcode = '42501';
  end if;
  return query
  select b.id, b.profile->>'name', b.profile->>'sector', b.profile->>'product',
         b.profile#>>'{about,description}', b.approval_status, b.approval_note,
         u.email::text, p.display_name,
         (select count(*)::integer from public.business_members m where m.workspace_id = b.id),
         b.created_at, b.reviewed_at
  from public.business_workspaces b
  left join auth.users u on u.id = b.owner_id
  left join public.profiles p on p.id = b.owner_id
  order by (b.approval_status = 'pending') desc, b.created_at desc
  limit 500;
end $$;

create function public.review_workspace(p_workspace uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner required' using errcode = '42501';
  end if;
  if length(p_note) > 500 then raise exception 'Note too long'; end if;
  update public.business_workspaces
  set approval_status = case when p_approve then 'approved' else 'rejected' end,
      approval_note = case when p_approve then null else nullif(trim(p_note), '') end,
      reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_workspace and approval_status = 'pending';
  if not found then raise exception 'Company is not waiting for approval'; end if;
  insert into public.audit_events(actor_id, action, entity_id)
  values (auth.uid(), case when p_approve then 'business_approved' else 'business_rejected' end, p_workspace);
end $$;

revoke all on function private.is_platform_owner() from public, anon;
grant execute on function private.is_platform_owner() to authenticated;
revoke all on function public.my_workspace_application(), public.am_platform_owner(),
  public.platform_workspaces(), public.review_workspace(uuid, boolean, text) from public, anon;
grant execute on function public.my_workspace_application(), public.am_platform_owner(),
  public.platform_workspaces(), public.review_workspace(uuid, boolean, text) to authenticated;

commit;
