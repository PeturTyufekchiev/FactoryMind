-- Keep legacy table reads owner-scoped; writes also require an administrator.
-- The new business_* tables already prohibit all direct writes.
begin;
drop policy factory_owner on public.factories;
create policy factory_owner_read on public.factories for select to authenticated using(owner_id=auth.uid());
create policy factory_owner_write on public.factories for all to authenticated using(owner_id=auth.uid() and private.is_admin()) with check(owner_id=auth.uid() and private.is_admin());
drop policy line_owner on public.production_lines;
create policy line_owner_read on public.production_lines for select to authenticated using(exists(select 1 from public.factories f where f.id=factory_id and f.owner_id=auth.uid()));
create policy line_owner_write on public.production_lines for all to authenticated using(private.is_admin() and exists(select 1 from public.factories f where f.id=factory_id and f.owner_id=auth.uid())) with check(private.is_admin() and exists(select 1 from public.factories f where f.id=factory_id and f.owner_id=auth.uid()));
drop policy machine_owner on public.machines;
create policy machine_owner_read on public.machines for select to authenticated using(exists(select 1 from public.production_lines l join public.factories f on f.id=l.factory_id where l.id=line_id and f.owner_id=auth.uid()));
create policy machine_owner_write on public.machines for all to authenticated using(private.is_admin() and exists(select 1 from public.production_lines l join public.factories f on f.id=l.factory_id where l.id=line_id and f.owner_id=auth.uid())) with check(private.is_admin() and exists(select 1 from public.production_lines l join public.factories f on f.id=l.factory_id where l.id=line_id and f.owner_id=auth.uid()));
commit;
