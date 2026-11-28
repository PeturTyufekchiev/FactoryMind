-- Exact requested demo accounts. No passwords or auth.users creation/deletion.
-- Run AFTER 202611250003_editor_portfolio.sql, in the trusted Supabase SQL Editor.
begin;
create temporary table fm_requested_accounts(email text primary key,slug text,role text,display_name text) on commit drop;
alter table fm_requested_accounts enable row level security;
insert into fm_requested_accounts values
 ('pepietrash+factory-admin@gmail.com',null,'administrator','FactoryMind · Общ администратор'),
 ('pepietrash+factory-operator@gmail.com',null,'operator','FactoryMind · Общ оператор'),
 ('pepietrash+heavyclayadmin@gmail.com','heavy-clay','administrator','Heavy Clay · Администратор'),
 ('pepietrash+heavyclayoperator@gmail.com','heavy-clay','operator','Heavy Clay · Оператор'),
 ('pepietrash+heavyclayeditor@gmail.com','heavy-clay','editor','Heavy Clay · Редактор'),
 ('pepietrash+lumosautoadmin@gmail.com','lumos-led','administrator','Lumos Auto · Администратор'),
 ('pepietrash+lumosautooperator@gmail.com','lumos-led','operator','Lumos Auto · Оператор'),
 ('pepietrash+lumosautoeditor@gmail.com','lumos-led','editor','Lumos Auto · Редактор'),
 ('pepietrash+vedrepackadmin@gmail.com','verde-pack','administrator','VerdePack · Администратор'),
 ('pepietrash+vedrepackoperator@gmail.com','verde-pack','operator','VerdePack · Оператор'),
 ('pepietrash+vedrepackeditor@gmail.com','verde-pack','editor','VerdePack · Редактор');
do $$ begin
 if (select count(*) from auth.users u join fm_requested_accounts r on lower(u.email)=r.email where r.slug is null and u.email_confirmed_at is not null)<>2 then raise exception 'Both overview accounts must exist and have confirmed emails'; end if;
 if (select count(*) from public.business_workspaces where slug in ('heavy-clay','lumos-led','verde-pack'))<>3 then raise exception 'The three business workspaces must exist'; end if;
end $$;
insert into public.profiles(id,display_name) select u.id,r.display_name from auth.users u join fm_requested_accounts r on lower(u.email)=r.email on conflict(id) do nothing;
update public.profiles p set display_name=r.display_name,role=r.role from auth.users u join fm_requested_accounts r on lower(u.email)=r.email where p.id=u.id;
update auth.users u set raw_user_meta_data=coalesce(u.raw_user_meta_data,'{}')||jsonb_build_object('display_name',r.display_name) from fm_requested_accounts r where lower(u.email)=r.email;
-- Explicitly marked as our three factories; no ownership or access changes to unrelated businesses.
update public.business_workspaces set owner_id=(select id from auth.users where lower(email)='pepietrash+factory-admin@gmail.com') where slug in ('heavy-clay','lumos-led','verde-pack');
insert into public.business_portfolio_access(owner_id,viewer_id,role)
 select owner_user.id,viewer.id,r.role from auth.users owner_user cross join auth.users viewer join fm_requested_accounts r on lower(viewer.email)=r.email
 where lower(owner_user.email)='pepietrash+factory-admin@gmail.com' and r.slug is null
 on conflict(owner_id,viewer_id) do update set role=excluded.role;
-- Single-business accounts must have no other direct business/portfolio memberships.
delete from public.business_members m using auth.users u,fm_requested_accounts r where m.user_id=u.id and lower(u.email)=r.email and r.slug is not null and m.workspace_id not in (select id from public.business_workspaces where slug=r.slug);
delete from public.business_portfolio_access a using auth.users u,fm_requested_accounts r where a.viewer_id=u.id and lower(u.email)=r.email and r.slug is not null;
-- Remove superseded pending aliases from the earlier four-account setup, preserving Auth users.
delete from public.business_invites where email in ('pepietrash+lumos-admin@gmail.com','pepietrash+lumos-operator@gmail.com','pepietrash+vedrepack-admin@gmail.com');
insert into public.business_members(workspace_id,user_id,role)
 select w.id,u.id,r.role from fm_requested_accounts r join public.business_workspaces w on w.slug=r.slug join auth.users u on lower(u.email)=r.email where u.email_confirmed_at is not null
 on conflict(workspace_id,user_id) do update set role=excluded.role;
insert into public.business_invites(workspace_id,email,role,invited_by)
 select w.id,r.email,r.role,(select id from auth.users where lower(email)='pepietrash+factory-admin@gmail.com')
 from fm_requested_accounts r join public.business_workspaces w on w.slug=r.slug
 where not exists(select 1 from auth.users u where lower(u.email)=r.email and u.email_confirmed_at is not null)
 on conflict(workspace_id,email) do update set role=excluded.role;
delete from public.business_invites i using fm_requested_accounts r,auth.users u where i.email=r.email and lower(u.email)=r.email and u.email_confirmed_at is not null;
insert into public.audit_events(actor_id,action,details) select id,'demo_accounts_scoped',jsonb_build_object('requested_accounts',11,'businesses',3,'editor_layout_only',true) from auth.users where lower(email)='pepietrash+factory-admin@gmail.com';
commit;
select r.email,r.display_name,r.role,coalesce(r.slug,'Our business portfolio') as access_scope,u.id is not null as account_exists,coalesce(u.email_confirmed_at is not null,false) as email_confirmed
from (values
 ('pepietrash+factory-admin@gmail.com','FactoryMind · Общ администратор','administrator',null::text),
 ('pepietrash+factory-operator@gmail.com','FactoryMind · Общ оператор','operator',null::text),
 ('pepietrash+heavyclayadmin@gmail.com','Heavy Clay · Администратор','administrator','heavy-clay'),
 ('pepietrash+heavyclayoperator@gmail.com','Heavy Clay · Оператор','operator','heavy-clay'),
 ('pepietrash+heavyclayeditor@gmail.com','Heavy Clay · Редактор','editor','heavy-clay'),
 ('pepietrash+lumosautoadmin@gmail.com','Lumos Auto · Администратор','administrator','lumos-led'),
 ('pepietrash+lumosautooperator@gmail.com','Lumos Auto · Оператор','operator','lumos-led'),
 ('pepietrash+lumosautoeditor@gmail.com','Lumos Auto · Редактор','editor','lumos-led'),
 ('pepietrash+vedrepackadmin@gmail.com','VerdePack · Администратор','administrator','verde-pack'),
 ('pepietrash+vedrepackoperator@gmail.com','VerdePack · Оператор','operator','verde-pack'),
 ('pepietrash+vedrepackeditor@gmail.com','VerdePack · Редактор','editor','verde-pack')
) r(email,display_name,role,slug) left join auth.users u on lower(u.email)=r.email order by r.email;
