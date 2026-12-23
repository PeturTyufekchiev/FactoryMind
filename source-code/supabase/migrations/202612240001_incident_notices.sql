-- A breakdown rings the bell of everyone in the company the moment it is registered.
begin;

create function private.notify_asset_incident() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.maintenance_notifications(workspace_id, asset_id, category, title, priority, dedup_key)
  select new.workspace_id, new.asset_id, 'incident',
    'Авария: ' || a.name || ' · ' || left(new.description, 160), new.severity, 'incident:' || new.id
  from public.asset_passports a where a.id = new.asset_id;
  return null;
end;
$$;
revoke all on function private.notify_asset_incident() from public;

-- An old breakdown written down later is a record, not an alarm.
create trigger asset_incident_notice after insert on public.asset_incidents
  for each row when (new.occurred_at > now() - interval '1 day')
  execute function private.notify_asset_incident();

commit;
