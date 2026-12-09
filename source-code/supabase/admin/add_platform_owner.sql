-- Run by hand in the Supabase SQL editor, once, after 202612090002_company_approval.sql.
-- Marks an existing app account as platform owner: it then opens the platform
-- console and can approve new companies. Replace the address before running.
insert into public.platform_owners(user_id)
select id from auth.users where email = lower('OWNER-EMAIL@example.com')
on conflict do nothing;
