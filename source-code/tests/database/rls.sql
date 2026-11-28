-- Run in a disposable Supabase project AFTER the migration, using SQL editor as postgres.
-- All fixtures and role changes roll back. Passed on the newly-created empty FactoryMind project on 2026-11-24.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(12);
insert into auth.users(id,email) values
('00000000-0000-4000-a000-000000000001','operator-one@example.invalid'),
('00000000-0000-4000-a000-000000000002','operator-two@example.invalid'),
('00000000-0000-4000-a000-000000000003','administrator@example.invalid');
update public.profiles set role='administrator' where id='00000000-0000-4000-a000-000000000003';
insert into public.simulation_scenarios(id,owner_id,name,configuration) values
('10000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000001','Private scenario one','{}'),
('10000000-0000-4000-a000-000000000002','00000000-0000-4000-a000-000000000002','Private scenario two','{}');
insert into public.financial_parameters(name,margin_per_good_unit,fixed_cost_per_hour,variable_cost_per_unit,investment,hours_per_month,period_months,assumptions) values('Temporary RLS fixture',1,1,1,1,1,1,'Test fixture; rolled back');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a000-000000000001","role":"authenticated"}',true);
select is((select role from public.profiles where id=auth.uid()),'operator','New users are operators');
select is((select count(*)::integer from public.simulation_scenarios),1,'Operator sees only own scenario');
select is((select count(*)::integer from public.profiles),1,'Operator sees only own profile');
select throws_ok($$update public.profiles set role='administrator' where id=auth.uid()$$,'42501',null,'Direct self-promotion is denied');
select throws_ok($$select public.set_user_role(auth.uid(),'administrator')$$,'42501','Administrator required','Role RPC denies an operator');
select throws_ok($$insert into public.simulation_scenarios(owner_id,name,configuration) values('00000000-0000-4000-a000-000000000002','Forged owner','{}')$$,'42501',null,'Forged ownership is denied');
select throws_ok($$select public.import_dataset('forged.csv','oee','[]','{}',repeat('a',64))$$,'42501','Administrator required','Operator cannot import');
select is((select count(*)::integer from public.financial_parameters),0,'Operator cannot view financial parameters');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-a000-000000000003","role":"authenticated"}',true);
select is((select count(*)::integer from public.profiles),3,'Administrator can view profiles');
select lives_ok($$select public.set_user_role('00000000-0000-4000-a000-000000000002','administrator')$$,'Administrator can assign a role through RPC');
select is((select count(*)::integer from public.audit_events where action='set_user_role'),1,'Role changes are audited');
reset role;
set local role anon;
select throws_ok($$select * from public.simulation_scenarios$$,'42501',null,'Anonymous database reads denied');
reset role;
select count(*) = 0 as all_tests_passed from finish();
rollback;
