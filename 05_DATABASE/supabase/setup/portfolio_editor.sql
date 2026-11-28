-- Run in the Supabase SQL Editor after confirming the editor's email.
begin;
do $$
declare
  editor_id uuid;
  owner_id_for_editor uuid;
begin
  select id into strict editor_id from auth.users
    where lower(email) = 'pepietrash+factory-editor@gmail.com' and email_confirmed_at is not null;
  select id into strict owner_id_for_editor from auth.users
    where lower(email) = 'pepietrash+factory-admin@gmail.com';
  if not exists (
    select 1 from public.business_portfolio_access
    where owner_id = owner_id_for_editor and viewer_id = owner_id_for_editor
      and role = 'administrator'
  ) then
    raise exception 'FactoryMind administrator portfolio not found';
  end if;
  alter table public.business_portfolio_access
    drop constraint business_portfolio_access_role_check;
  alter table public.business_portfolio_access
    add constraint business_portfolio_access_role_check
    check (role in ('administrator', 'operator', 'editor'));
  insert into public.profiles (id, display_name, role)
    values (editor_id, 'FactoryMind · Общ редактор', 'editor')
    on conflict (id) do update set display_name = excluded.display_name, role = excluded.role;
  insert into public.business_portfolio_access (owner_id, viewer_id, role)
    values (owner_id_for_editor, editor_id, 'editor')
    on conflict (owner_id, viewer_id) do update set role = excluded.role;
end
$$;
commit;
