begin;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+factory-admin@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>3 then raise exception 'Incorrect scope: factory-admin'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'administrator' ) then raise exception 'Incorrect role or factory: factory-admin'; end if;
if public.can_create_business() is distinct from true then raise exception 'Incorrect creation permission: factory-admin';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+factory-operator@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>3 then raise exception 'Incorrect scope: factory-operator'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'operator' ) then raise exception 'Incorrect role or factory: factory-operator'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 begin perform public.save_business(w,p,rev);raise exception 'Operator edited factory';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+heavyclayadmin@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: HeavyClayAdmin'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'administrator' or b.slug<>'heavy-clay') then raise exception 'Incorrect role or factory: HeavyClayAdmin'; end if;
if public.can_create_business() is distinct from false then raise exception 'Incorrect creation permission: HeavyClayAdmin';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+heavyclayoperator@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: HeavyClayOperator'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'operator' or b.slug<>'heavy-clay') then raise exception 'Incorrect role or factory: HeavyClayOperator'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 begin perform public.save_business(w,p,rev);raise exception 'Operator edited factory';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+heavyclayeditor@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: HeavyClayEditor'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'editor' or b.slug<>'heavy-clay') then raise exception 'Incorrect role or factory: HeavyClayEditor'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 perform public.save_business(w,p,rev);
 begin perform public.save_business(w,p,rev+1,'{}'::jsonb);raise exception 'Editor replaced data';exception when insufficient_privilege then null;end;
 begin perform public.add_business_member(w,'nobody@example.invalid','administrator');raise exception 'Editor managed people';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+lumosautoadmin@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: LumosAutoAdmin'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'administrator' or b.slug<>'lumos-led') then raise exception 'Incorrect role or factory: LumosAutoAdmin'; end if;
if public.can_create_business() is distinct from false then raise exception 'Incorrect creation permission: LumosAutoAdmin';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+lumosautooperator@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: LumosAutoOperator'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'operator' or b.slug<>'lumos-led') then raise exception 'Incorrect role or factory: LumosAutoOperator'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 begin perform public.save_business(w,p,rev);raise exception 'Operator edited factory';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+lumosautoeditor@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: LumosAutoEditor'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'editor' or b.slug<>'lumos-led') then raise exception 'Incorrect role or factory: LumosAutoEditor'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 perform public.save_business(w,p,rev);
 begin perform public.save_business(w,p,rev+1,'{}'::jsonb);raise exception 'Editor replaced data';exception when insufficient_privilege then null;end;
 begin perform public.add_business_member(w,'nobody@example.invalid','administrator');raise exception 'Editor managed people';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+vedrepackadmin@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: VedrePackAdmin'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'administrator' or b.slug<>'verde-pack') then raise exception 'Incorrect role or factory: VedrePackAdmin'; end if;
if public.can_create_business() is distinct from false then raise exception 'Incorrect creation permission: VedrePackAdmin';end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+vedrepackoperator@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: VedrePackOperator'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'operator' or b.slug<>'verde-pack') then raise exception 'Incorrect role or factory: VedrePackOperator'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 begin perform public.save_business(w,p,rev);raise exception 'Operator edited factory';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select id::text from auth.users where lower(email)='pepietrash+vedrepackeditor@gmail.com'),true);
set local role authenticated;
do $$ declare w uuid; p jsonb; rev integer; begin
 if (select count(*) from public.my_business_access())<>1 then raise exception 'Incorrect scope: VedrePackEditor'; end if;
 if exists(select 1 from public.my_business_access() a join public.business_workspaces b on b.id=a.workspace_id where a.role<>'editor' or b.slug<>'verde-pack') then raise exception 'Incorrect role or factory: VedrePackEditor'; end if;
select id,profile,revision into w,p,rev from public.business_workspaces limit 1;
 perform public.save_business(w,p,rev);
 begin perform public.save_business(w,p,rev+1,'{}'::jsonb);raise exception 'Editor replaced data';exception when insufficient_privilege then null;end;
 begin perform public.add_business_member(w,'nobody@example.invalid','administrator');raise exception 'Editor managed people';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin if (select count(*) from auth.users u join public.profiles p on p.id=u.id where u.raw_user_meta_data->>'display_name'=p.display_name and u.email_confirmed_at is not null)<>11 then raise exception 'Display name or confirmation mismatch';end if;
 if not exists(select 1 from pg_class where oid='public.business_portfolio_access'::regclass and relrowsecurity) then raise exception 'Portfolio RLS missing';end if;end $$;
rollback;
select true as all_account_role_checks_passed,41 as assertions_passed;