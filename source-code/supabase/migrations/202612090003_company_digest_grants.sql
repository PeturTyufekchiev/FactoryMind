-- The notify-pending-companies Edge Function runs with the service role, which
-- earlier hardening left without table access. It needs only to list waiting
-- companies and record when the owner was emailed: nothing else is granted.
grant select (id, profile, created_at, owner_notified_at, approval_status)
  on public.business_workspaces to service_role;
grant update (owner_notified_at)
  on public.business_workspaces to service_role;
