-- Access starts from the person's own rows. Before, every company in the base was
-- checked one by one, so each sign-in grew slower with every new customer.
-- The rules are those of private.business_role: two-factor code, approved
-- companies only, and the highest role when there are several.
begin;

create index business_workspaces_owner on public.business_workspaces(owner_id);
create index business_portfolio_viewer on public.business_portfolio_access(viewer_id);

create function private.my_companies() returns table(workspace_id uuid, role text)
language sql stable security definer set search_path = '' as $$
  select distinct on (b.id) b.id, r.role from (
    select m.workspace_id, m.role from public.business_members m
    where m.user_id = (select auth.uid())
    union all
    select o.id, a.role from public.business_portfolio_access a
    join public.business_workspaces o on o.owner_id = a.owner_id
    where a.viewer_id = (select auth.uid())
  ) r
  join public.business_workspaces b on b.id = r.workspace_id
  where b.approval_status = 'approved' and (select private.mfa_ok())
  order by b.id, case r.role when 'administrator' then 3 when 'editor' then 2 else 1 end desc;
$$;
revoke all on function private.my_companies() from public, anon;
grant execute on function private.my_companies() to authenticated;

create or replace function public.my_business_access() returns table(workspace_id uuid, role text)
language sql stable security definer set search_path = '' as $$
  select c.workspace_id, c.role from private.my_companies() c;
$$;

-- The list is made once per query and then looked up by the primary key.
alter policy business_read on public.business_workspaces
  using (id = any(array(select c.workspace_id from private.my_companies() c)));

commit;
