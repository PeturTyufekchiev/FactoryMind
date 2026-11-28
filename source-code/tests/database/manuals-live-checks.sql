begin;
do $check$
declare w uuid; ed uuid; op uuid; other_user uuid; machine text; document uuid; content_value text;
begin
 select id,profile#>>'{baseline,machines,0,id}' into w,machine from public.business_workspaces where slug='heavy-clay';
 select id into ed from auth.users where lower(email)='pepietrash+heavyclayeditor@gmail.com';
 select id into op from auth.users where lower(email)='pepietrash+heavyclayoperator@gmail.com';
 select id into other_user from auth.users where lower(email)='pepietrash+lumosautoadmin@gmail.com';
 content_value:=encode(convert_to('%PDF-1.4 Test fixture','UTF8'),'base64');
 perform set_config('request.jwt.claim.sub',ed::text,true);set local role authenticated;
 document:=public.save_machine_manual(w,machine,'temporary-test.pdf',content_value,'Test','Test');
 if document is null then raise exception 'Upload failed';end if;
 reset role;perform set_config('request.jwt.claim.sub',op::text,true);set local role authenticated;
 if (select content from public.machine_manuals where id=document) is distinct from content_value then raise exception 'Operator cannot read';end if;
 begin perform public.save_machine_manual(w,machine,'forbidden.pdf',content_value);raise exception 'Operator upload allowed';exception when insufficient_privilege then null;end;
 begin perform public.remove_machine_manual(document);raise exception 'Operator removal allowed';exception when insufficient_privilege then null;end;
 reset role;perform set_config('request.jwt.claim.sub',other_user::text,true);set local role authenticated;
 if exists(select 1 from public.machine_manuals where id=document) then raise exception 'Foreign document visible';end if;
 begin perform public.remove_machine_manual(document);raise exception 'Foreign removal allowed';exception when insufficient_privilege then null;end;
 reset role;perform set_config('request.jwt.claim.sub',ed::text,true);set local role authenticated;
 perform public.remove_machine_manual(document);
 if exists(select 1 from public.machine_manuals where id=document) then raise exception 'Removal failed';end if;
 reset role;
 if not (select relrowsecurity from pg_class where oid='public.machine_manuals'::regclass) then raise exception 'RLS missing';end if;
end $check$;
rollback;
select true as manuals_checks_passed,8 as assertions_passed;