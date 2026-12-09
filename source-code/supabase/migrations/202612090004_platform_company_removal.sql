-- The platform owner can take an approved company out of use.
-- Suspend: reversible. The company returns to "rejected" with a note; nobody can
-- open its data, and the owner can restore it later with everything intact.
-- Delete: permanent. Uses the same purge as an administrator deleting their own
-- company, and requires the company name typed exactly as confirmation.

create function public.platform_suspend_workspace(p_workspace uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner required' using errcode = '42501';
  end if;
  if length(p_note) > 500 then raise exception 'Note too long'; end if;
  update public.business_workspaces
  set approval_status = 'rejected',
      approval_note = coalesce(nullif(trim(p_note), ''), 'Достъпът е спрян от екипа на FactoryMind.'),
      reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_workspace and approval_status = 'approved';
  if not found then raise exception 'Company is not active'; end if;
  insert into public.audit_events(actor_id, action, entity_id)
  values (auth.uid(), 'business_suspended', p_workspace);
end $$;

create function public.platform_restore_workspace(p_workspace uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner required' using errcode = '42501';
  end if;
  update public.business_workspaces
  set approval_status = 'approved', approval_note = null,
      reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_workspace and approval_status = 'rejected';
  if not found then raise exception 'Company is not suspended or rejected'; end if;
  insert into public.audit_events(actor_id, action, entity_id)
  values (auth.uid(), 'business_restored', p_workspace);
end $$;

create function public.platform_delete_workspace(p_workspace uuid, p_confirmation text)
returns void
language plpgsql security definer set search_path = '' as $$
declare company_name text;
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner required' using errcode = '42501';
  end if;
  select profile->>'name' into company_name
  from public.business_workspaces where id = p_workspace for update;
  if company_name is null or p_confirmation is distinct from company_name then
    raise exception 'Confirmation mismatch';
  end if;
  perform private.purge_business(p_workspace);
  -- The purge removes the company's own audit trail, so record this separately.
  insert into public.audit_events(actor_id, action, entity_id, details)
  values (auth.uid(), 'business_deleted_by_platform', null,
          jsonb_build_object('workspace_id', p_workspace, 'name', company_name));
end $$;

revoke all on function public.platform_suspend_workspace(uuid, text),
  public.platform_restore_workspace(uuid),
  public.platform_delete_workspace(uuid, text) from public, anon;
grant execute on function public.platform_suspend_workspace(uuid, text),
  public.platform_restore_workspace(uuid),
  public.platform_delete_workspace(uuid, text) to authenticated;

-- Timeline for the owner console: decisions on companies, newest first. Only the
-- company name and who acted; nothing about a company's production data.
create function public.platform_activity(p_limit integer default 60)
returns table(at timestamptz, action text, workspace_id uuid, company text, actor text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_owner() then
    raise exception 'Platform owner required' using errcode = '42501';
  end if;
  return query
  select e.created_at, e.action, coalesce(e.entity_id, (e.details->>'workspace_id')::uuid),
         coalesce(b.profile->>'name', e.details->>'name'),
         coalesce(nullif(p.display_name, ''), u.email::text)
  from public.audit_events e
  left join public.business_workspaces b on b.id = e.entity_id
  left join public.profiles p on p.id = e.actor_id
  left join auth.users u on u.id = e.actor_id
  where e.action in ('business_created', 'business_resubmitted', 'business_approved',
                     'business_rejected', 'business_suspended', 'business_restored',
                     'business_deleted_by_platform')
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200);
end $$;

revoke all on function public.platform_activity(integer) from public, anon;
grant execute on function public.platform_activity(integer) to authenticated;

-- Emails to a company's owner when it is approved, rejected, suspended or restored.
-- A trigger queues one notice per change of status; the scheduled Edge Function
-- sends them and records when. Only the service role can read the queue.
create table public.company_notices (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
  status text not null check (status in ('approved', 'rejected')),
  previous_status text not null,
  note text,
  recipient text,
  company text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index company_notices_unsent_idx on public.company_notices(created_at) where sent_at is null;
alter table public.company_notices enable row level security;
revoke all on public.company_notices from public, anon, authenticated;
grant select on public.company_notices to service_role;
grant update (sent_at) on public.company_notices to service_role;

create function private.queue_company_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.company_notices(workspace_id, status, previous_status, note, recipient, company)
  values (new.id, new.approval_status, old.approval_status, new.approval_note,
          (select u.email::text from auth.users u where u.id = new.owner_id),
          coalesce(new.profile->>'name', ''));
  return null;
end $$;
revoke all on function private.queue_company_notice() from public, anon, authenticated;

create trigger business_decision_notice
after update of approval_status on public.business_workspaces
for each row
when (old.approval_status is distinct from new.approval_status
      and new.approval_status in ('approved', 'rejected'))
execute function private.queue_company_notice();

-- Once the platform owner turns on two-factor sign-in, owner powers need a
-- session confirmed with the code: a stolen password alone is not enough.
create or replace function private.is_platform_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.platform_owners where user_id = auth.uid())
     and (coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
          or not exists(select 1 from auth.mfa_factors f
                        where f.user_id = auth.uid() and f.status = 'verified'));
$$;
