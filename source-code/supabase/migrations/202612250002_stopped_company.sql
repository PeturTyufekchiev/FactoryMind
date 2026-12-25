-- A company that was in use and then stopped by the platform keeps its machines and
-- settings when its owner sends the first form again. Before, that form put the starter
-- line over the real one and archived every machine record. The owner is also told that
-- the access is stopped, not that the application was refused.
-- Publish the matching site build first: older builds do not know the status "suspended".
begin;

-- Every change from approved to rejected leaves a notice with its previous status.
create function private.company_was_stopped(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.company_notices
                where workspace_id = w and previous_status = 'approved');
$$;
revoke all on function private.company_was_stopped(uuid) from public, anon, authenticated;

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
      set profile = case when private.company_was_stopped(w) then profile else p_profile end,
          approval_status = 'pending', approval_note = null,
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

create or replace function public.my_workspace_application()
returns table(workspace_id uuid, name text, status text, note text, submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.profile->>'name',
    case when b.approval_status = 'rejected' and private.company_was_stopped(b.id)
      then 'suspended' else b.approval_status end,
    b.approval_note, b.created_at
  from public.business_workspaces b
  where b.owner_id = auth.uid() and b.approval_status <> 'approved'
  order by b.created_at desc
  limit 1;
$$;

commit;
