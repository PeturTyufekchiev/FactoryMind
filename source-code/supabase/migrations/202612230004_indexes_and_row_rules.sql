-- Reading must not slow down as the tables fill up with the rows of other companies.
begin;

-- 1. Foreign keys the app filters by, or that are searched once for every job, part
-- or machine when a company is removed. The "who did it" keys (created_by,
-- confirmed_by, ...) stay without an index: they are searched only when an account is
-- deleted, once per table, and every index makes each write slower.
create index notification_reads_user on public.notification_reads(user_id);
create index asset_incidents_workspace on public.asset_incidents(workspace_id);
create index work_orders_asset on public.work_orders(asset_id);
create index work_orders_incident on public.work_orders(incident_id);
create index part_reservations_part on public.part_reservations(part_id);
create index stock_movements_part on public.stock_movements(part_id);
create index stock_movements_job on public.stock_movements(job_id);
create index purchase_requests_workspace on public.purchase_requests(workspace_id);
create index purchase_requests_part on public.purchase_requests(part_id);
create index maintenance_knowledge_workspace on public.maintenance_knowledge(workspace_id);
create index maintenance_knowledge_job on public.maintenance_knowledge(job_id);
create index maintenance_attachments_workspace on public.maintenance_attachments(workspace_id);
create index maintenance_attachments_job on public.maintenance_attachments(job_id);
create index maintenance_notifications_asset on public.maintenance_notifications(asset_id);
create index maintenance_notifications_job on public.maintenance_notifications(job_id);
create index maintenance_notifications_part on public.maintenance_notifications(part_id);
create index factory_profile_proposals_workspace on public.factory_profile_proposals(workspace_id);
create index role_change_notices_user on public.role_change_notices(user_id);

-- 2. The person's companies are listed once per query (as in business_read), instead
-- of asking private.business_member again for every row.
alter policy asset_read on public.asset_passports
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));
alter policy company_read on public.asset_incidents
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));
alter policy company_read on public.work_orders
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));
alter policy company_read on public.spare_parts
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));
alter policy company_read on public.maintenance_knowledge
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));
alter policy company_read on public.maintenance_notifications
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));
alter policy company_read on public.purchase_requests
  using (workspace_id = any(array(select c.workspace_id from private.my_companies() c)));

alter policy observation_read on public.asset_observations using (exists (
  select 1 from public.asset_passports a where a.id = asset_id
  and a.workspace_id = any(array(select c.workspace_id from private.my_companies() c))));
alter policy reservation_read on public.part_reservations using (exists (
  select 1 from public.work_orders j where j.id = job_id
  and j.workspace_id = any(array(select c.workspace_id from private.my_companies() c))));
alter policy movement_read on public.stock_movements using (exists (
  select 1 from public.spare_parts p where p.id = part_id
  and p.workspace_id = any(array(select c.workspace_id from private.my_companies() c))));
alter policy vote_read on public.knowledge_votes using (exists (
  select 1 from public.maintenance_knowledge k where k.id = knowledge_id
  and k.workspace_id = any(array(select c.workspace_id from private.my_companies() c))));

-- Money stays with the administrators.
alter policy cost_admin on public.maintenance_costs using (exists (
  select 1 from public.work_orders j where j.id = job_id
  and j.workspace_id = any(array(select c.workspace_id from private.my_companies() c where c.role = 'administrator'))));
alter policy price_admin on public.part_prices using (exists (
  select 1 from public.spare_parts p where p.id = part_id
  and p.workspace_id = any(array(select c.workspace_id from private.my_companies() c where c.role = 'administrator'))));
alter policy asset_finance_read on public.asset_finance using (exists (
  select 1 from public.asset_passports a where a.id = asset_id
  and a.workspace_id = any(array(select c.workspace_id from private.my_companies() c where c.role = 'administrator'))));

-- 3. auth.uid() is worked out once per query, not once per row.
alter policy profiles_read on public.profiles using (id = (select auth.uid()));
alter policy profiles_own_name on public.profiles
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy read_self on public.notification_reads using (user_id = (select auth.uid()));
alter policy read_factory_profile_proposals on public.factory_profile_proposals
  using (private.business_member(workspace_id, true)
    or (author_id = (select auth.uid()) and private.business_member(workspace_id)));
alter policy scenario_read on public.simulation_scenarios
  using (owner_id = (select auth.uid())
    or (shared and workspace_id = any(array(select c.workspace_id from private.my_companies() c))));
alter policy scenario_insert on public.simulation_scenarios
  with check (owner_id = (select auth.uid())
    and (workspace_id is null or private.business_member(workspace_id)));
alter policy scenario_update on public.simulation_scenarios
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid())
    and (workspace_id is null or private.business_member(workspace_id)));
alter policy scenario_delete on public.simulation_scenarios
  using (owner_id = (select auth.uid()) or (shared and private.business_member(workspace_id, true)));
alter policy result_insert on public.simulation_results with check (exists (
  select 1 from public.simulation_scenarios s where s.id = scenario_id and s.owner_id = (select auth.uid())));
alter policy result_delete on public.simulation_results using (exists (
  select 1 from public.simulation_scenarios s where s.id = scenario_id and s.owner_id = (select auth.uid())));
alter policy imported_owner on public.datasets using (imported_by = (select auth.uid()));
alter policy shift_owner on public.production_shifts using (exists (
  select 1 from public.datasets d where d.id = dataset_id and d.imported_by = (select auth.uid())));
alter policy downtime_owner on public.downtime_events using (exists (
  select 1 from public.datasets d where d.id = dataset_id and d.imported_by = (select auth.uid())));

commit;
