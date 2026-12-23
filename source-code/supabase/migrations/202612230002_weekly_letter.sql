-- The Monday letter to company administrators: who gets it, who switched it
-- off, and what was already sent. Sent by the Edge Function weekly-letter.
begin;

alter table public.profiles add column weekly_email boolean not null default true;
grant update(weekly_email) on public.profiles to authenticated;

create table public.weekly_letters(
  workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  week date not null,
  sent_at timestamptz not null default now(),
  primary key (workspace_id, user_id, week)
);
alter table public.weekly_letters enable row level security;
revoke all on public.weekly_letters from public, anon, authenticated;
grant select, insert, delete on public.weekly_letters to service_role;

-- Addresses and production data together: only the server function may ask.
-- shortcut: 250 letters a run, below Brevo's free 300 a day; page through them when there are more.
create function public.weekly_letter_recipients(p_week date)
returns table(workspace_id uuid, user_id uuid, email text, company text, oee text, stops text)
language sql stable security definer set search_path = '' as $$
  select b.id, m.user_id, u.email::text, b.profile->>'name',
    b.csv_files#>>'{beforeOee,text}', b.csv_files#>>'{beforeDowntime,text}'
  from public.business_workspaces b
  join public.business_members m on m.workspace_id = b.id and m.role = 'administrator'
  join public.profiles p on p.id = m.user_id and p.weekly_email
  join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null
  where b.approval_status = 'approved'
    and b.updated_at > now() - interval '21 days'
    and btrim(coalesce(b.csv_files#>>'{beforeOee,text}', '')) <> ''
    and not exists (
      select 1 from public.weekly_letters w
      where w.workspace_id = b.id and w.user_id = m.user_id and w.week = p_week)
  order by b.created_at, m.user_id
  limit 250
$$;
revoke all on function public.weekly_letter_recipients(date) from public, anon, authenticated;
grant execute on function public.weekly_letter_recipients(date) to service_role;
commit;
