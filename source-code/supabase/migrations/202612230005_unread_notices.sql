-- The bell asks for one number, not for every notice and every read mark.
-- It runs with the rights of the caller, so the reading rules still apply.
begin;

create function public.unread_maintenance_notices(p_workspace uuid) returns integer
language sql stable security invoker set search_path = '' as $$
  select count(*)::int from public.maintenance_notifications n
  where n.workspace_id = p_workspace and not exists (
    select 1 from public.notification_reads r
    where r.notification_id = n.id and r.user_id = (select auth.uid()));
$$;
revoke all on function public.unread_maintenance_notices(uuid) from public, anon;
grant execute on function public.unread_maintenance_notices(uuid) to authenticated;

commit;
