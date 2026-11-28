begin;
select set_config('request.jwt.claim.sub','69332034-5f14-4a18-9cf6-59d5b7b71133',true);
set local role authenticated;
do $$ begin
 if not exists(select 1 from public.business_workspaces where slug='heavy-clay') then raise exception 'Own factory missing'; end if;
 if exists(select 1 from public.business_workspaces where slug in ('lumos-led','verde-pack')) then raise exception 'Cross-business leak'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','17ce51e2-8204-457b-ae92-491d40723e84',true);
set local role authenticated;
do $$ begin
 if not exists(select 1 from public.business_workspaces where slug='heavy-clay') then raise exception 'Operator factory missing'; end if;
 if exists(select 1 from public.business_workspaces where slug in ('lumos-led','verde-pack')) then raise exception 'Operator cross-business leak'; end if;
 begin perform public.create_business('{"schemaVersion":1,"id":"denied-test","name":"Denied","baseline":{"machines":[{},{}]}}'::jsonb); raise exception 'Operator created factory'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000001',true);
set local role authenticated;
do $$ begin if exists(select 1 from public.business_workspaces) then raise exception 'Unknown user sees factories'; end if; end $$;
rollback;
select true as business_isolation_checks_passed;