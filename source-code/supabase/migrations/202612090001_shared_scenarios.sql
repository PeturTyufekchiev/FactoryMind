-- Scenarios stay private by default. The author may share one with the team of
-- a single business workspace: its members can read and load it, while only the
-- author or a workspace administrator may delete it. Only the author edits it.
begin;

alter table public.simulation_scenarios
  add column workspace_id uuid references public.business_workspaces(id) on delete cascade,
  add column shared boolean not null default false,
  add constraint simulation_scenarios_shared_workspace
    check (not shared or workspace_id is not null);

create index simulation_scenarios_workspace_idx
  on public.simulation_scenarios(workspace_id)
  where shared;

drop policy scenario_owner on public.simulation_scenarios;

create policy scenario_read on public.simulation_scenarios
  for select to authenticated
  using (owner_id = auth.uid() or (shared and private.business_member(workspace_id)));

create policy scenario_insert on public.simulation_scenarios
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (workspace_id is null or private.business_member(workspace_id))
  );

create policy scenario_update on public.simulation_scenarios
  for update to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (workspace_id is null or private.business_member(workspace_id))
  );

create policy scenario_delete on public.simulation_scenarios
  for delete to authenticated
  using (
    owner_id = auth.uid()
    or (shared and private.business_member(workspace_id, true))
  );

-- Results follow their scenario: whoever may read the scenario may read its
-- result (the subquery is itself filtered by scenario_read); only the author writes.
drop policy result_owner on public.simulation_results;

create policy result_read on public.simulation_results
  for select to authenticated
  using (exists (
    select 1 from public.simulation_scenarios s where s.id = scenario_id
  ));

create policy result_insert on public.simulation_results
  for insert to authenticated
  with check (exists (
    select 1 from public.simulation_scenarios s
    where s.id = scenario_id and s.owner_id = auth.uid()
  ));

create policy result_delete on public.simulation_results
  for delete to authenticated
  using (exists (
    select 1 from public.simulation_scenarios s
    where s.id = scenario_id and s.owner_id = auth.uid()
  ));

commit;
