-- Apply once through the Supabase SQL editor or CLI. No service key is used in the frontend.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (length(display_name)<=120),
  role text not null default 'operator' check (role in ('operator','administrator')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='administrator');
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;
create function private.on_user_created() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'display_name','Потребител'),120));
  return new;
end;
$$;
revoke all on function private.on_user_created() from public;
create trigger factorymind_user_created after insert on auth.users for each row execute function private.on_user_created();
insert into public.profiles(id,display_name) select id,left(coalesce(raw_user_meta_data->>'display_name','Потребител'),120) from auth.users on conflict do nothing;
create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid() or private.is_admin());
create policy profiles_own_name on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
revoke all on public.profiles from anon,authenticated;
grant select on public.profiles to authenticated;
grant update(display_name) on public.profiles to authenticated;

create table public.factories(id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 1 and 200),description text not null default '',created_at timestamptz not null default now());
create table public.production_lines(id uuid primary key default gen_random_uuid(),factory_id uuid not null references public.factories(id),name text not null,assumptions text not null default '',created_at timestamptz not null default now());
create index production_lines_factory_idx on public.production_lines(factory_id);
create table public.machines(id uuid primary key default gen_random_uuid(),line_id uuid not null references public.production_lines(id),name text not null,position integer not null check(position>=0),capacity_per_minute numeric not null check(capacity_per_minute>=0 and capacity_per_minute<=10000),buffer_capacity integer not null check(buffer_capacity>=0 and buffer_capacity<=100000),parameters jsonb not null default '{}',unique(line_id,position));
create index machines_line_idx on public.machines(line_id);

create table public.datasets(id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 1 and 255),kind text not null check(kind in ('oee','downtime')),source_url text,attribution text not null default 'User-provided import; provenance must be reviewed',license text not null default 'Unverified for user import',checksum text not null check(checksum ~ '^[a-f0-9]{64}$'),quality_report jsonb not null default '{}',imported_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),unique(kind,checksum));
create index datasets_importer_idx on public.datasets(imported_by);
create table public.production_shifts(id uuid primary key default gen_random_uuid(),dataset_id uuid not null references public.datasets(id),source_row integer not null check(source_row>=2),shift_date date not null,oee numeric not null check(oee>=0),availability numeric not null check(availability>=0),performance numeric not null check(performance>=0),quality numeric not null check(quality>=0),good_seconds numeric not null check(good_seconds>=0),slow_seconds numeric not null check(slow_seconds>=0),planned_seconds numeric not null check(planned_seconds>=0),ideal_quantity numeric not null check(ideal_quantity>=0),planned_stop_seconds numeric not null check(planned_stop_seconds>=0),unplanned_stop_seconds numeric not null check(unplanned_stop_seconds>=0),good_quantity bigint not null check(good_quantity>=0),total_quantity bigint not null check(total_quantity>=good_quantity),unique(dataset_id,source_row));
create index shifts_dataset_date_idx on public.production_shifts(dataset_id,shift_date);
create table public.downtime_events(id uuid primary key default gen_random_uuid(),dataset_id uuid not null references public.datasets(id),source_row integer not null check(source_row>=2),shift_date date not null,product text not null,stop_group text not null,cause text not null,stop_type text not null check(stop_type in ('Unplanned','Planned - Included in OEE','Planned - Not included in OEE')),location text not null,operator_note text not null default '',started_at timestamp not null,ended_at timestamp not null check(ended_at>=started_at),duration_minutes numeric not null check(duration_minutes>=0),unique(dataset_id,source_row));
create index downtime_dataset_date_idx on public.downtime_events(dataset_id,shift_date);
create index downtime_location_idx on public.downtime_events(dataset_id,location);

create table public.simulation_scenarios(id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references public.profiles(id),name text not null check(length(name) between 1 and 120),configuration jsonb not null check(jsonb_typeof(configuration)='object'),created_at timestamptz not null default now());
create index scenarios_owner_idx on public.simulation_scenarios(owner_id);
create table public.simulation_results(id uuid primary key default gen_random_uuid(),scenario_id uuid not null references public.simulation_scenarios(id) on delete cascade,result jsonb not null check(jsonb_typeof(result)='object'),engine_version text not null default '1.0-fixed-step',created_at timestamptz not null default now());
create index results_scenario_idx on public.simulation_results(scenario_id);
create table public.financial_parameters(id uuid primary key default gen_random_uuid(),factory_id uuid references public.factories(id),name text not null,margin_per_good_unit numeric not null check(margin_per_good_unit>=0),fixed_cost_per_hour numeric not null check(fixed_cost_per_hour>=0),variable_cost_per_unit numeric not null check(variable_cost_per_unit>=0),investment numeric not null check(investment>=0),hours_per_month numeric not null check(hours_per_month>0),period_months numeric not null check(period_months>0),currency text not null default 'EUR' check(currency ~ '^[A-Z]{3}$'),assumptions text not null,created_at timestamptz not null default now());
create index finance_factory_idx on public.financial_parameters(factory_id);
create table public.audit_events(id bigint generated always as identity primary key,actor_id uuid references public.profiles(id),action text not null,entity_id uuid,details jsonb not null default '{}',created_at timestamptz not null default now());
create index audit_actor_time_idx on public.audit_events(actor_id,created_at);

-- PostgreSQL numeric accepts special values; forbid them explicitly as well as negative values.
do $$ declare c record; begin
  for c in select table_name,column_name from information_schema.columns where table_schema='public' and table_name in ('machines','production_shifts','downtime_events','financial_parameters') and data_type='numeric' loop
    execute format('alter table public.%I add constraint %I check (%I not in (''NaN''::numeric,''Infinity''::numeric,''-Infinity''::numeric))',c.table_name,'finite_'||c.column_name,c.column_name);
  end loop;
end $$;

-- Deny by default, then grant only the operations supported by RLS.
do $$ declare t text; begin
  foreach t in array array['factories','production_lines','machines','datasets','production_shifts','downtime_events','simulation_scenarios','simulation_results','financial_parameters','audit_events'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
  end loop;
  foreach t in array array['factories','production_lines','machines'] loop
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    execute format('create policy read_authenticated on public.%I for select to authenticated using(true)',t);
    execute format('create policy manage_admin on public.%I for all to authenticated using(private.is_admin()) with check(private.is_admin())',t);
  end loop;
  foreach t in array array['datasets','production_shifts','downtime_events'] loop
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy historical_read on public.%I for select to authenticated using(true)',t);
  end loop;
end $$;
grant select,insert,update,delete on public.simulation_scenarios,public.simulation_results to authenticated;
create policy scenario_owner on public.simulation_scenarios for all to authenticated using(owner_id=auth.uid() or private.is_admin()) with check(owner_id=auth.uid() or private.is_admin());
create policy result_owner on public.simulation_results for all to authenticated using(exists(select 1 from public.simulation_scenarios s where s.id=scenario_id and (s.owner_id=auth.uid() or private.is_admin()))) with check(exists(select 1 from public.simulation_scenarios s where s.id=scenario_id and (s.owner_id=auth.uid() or private.is_admin())));
grant select,insert,update,delete on public.financial_parameters to authenticated;
create policy finance_admin on public.financial_parameters for all to authenticated using(private.is_admin()) with check(private.is_admin());
grant select on public.audit_events to authenticated;
create policy audit_admin on public.audit_events for select to authenticated using(private.is_admin());

-- Imports are atomic and versioned. No UPDATE/DELETE grants exist for historical tables.
create function public.import_dataset(dataset_name text,dataset_kind text,records jsonb,quality_report jsonb,checksum text) returns uuid language plpgsql security definer set search_path='' as $$
declare dataset uuid; item jsonb;
begin
  if not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if records is null or jsonb_typeof(records) is distinct from 'array' or jsonb_array_length(records) not between 1 and 20000 or octet_length(records::text)>20000000 then raise exception 'Invalid import size'; end if;
  if dataset_kind not in ('oee','downtime') then raise exception 'Invalid dataset kind'; end if;
  insert into public.datasets(name,kind,checksum,quality_report,imported_by) values(dataset_name,dataset_kind,checksum,quality_report,auth.uid()) returning id into dataset;
  for item in select value from jsonb_array_elements(records) loop
    if dataset_kind='oee' then
      insert into public.production_shifts(dataset_id,source_row,shift_date,oee,availability,performance,quality,good_seconds,slow_seconds,planned_seconds,ideal_quantity,planned_stop_seconds,unplanned_stop_seconds,good_quantity,total_quantity)
      values(dataset,(item->>'sourceRow')::integer,(item->>'date')::date,(item->>'oee')::numeric,(item->>'availability')::numeric,(item->>'performance')::numeric,(item->>'quality')::numeric,(item->>'goodSeconds')::numeric,(item->>'slowSeconds')::numeric,(item->>'plannedSeconds')::numeric,(item->>'idealQuantity')::numeric,(item->>'plannedStopSeconds')::numeric,(item->>'unplannedStopSeconds')::numeric,(item->>'goodQuantity')::bigint,(item->>'totalQuantity')::bigint);
    else
      insert into public.downtime_events(dataset_id,source_row,shift_date,product,stop_group,cause,stop_type,location,operator_note,started_at,ended_at,duration_minutes)
      values(dataset,(item->>'sourceRow')::integer,(item->>'date')::date,item->>'product',item->>'group',item->>'cause',item->>'type',item->>'location',coalesce(item->>'note',''),(item->>'start')::timestamp,(item->>'end')::timestamp,(item->>'minutes')::numeric);
    end if;
  end loop;
  insert into public.audit_events(actor_id,action,entity_id,details) values(auth.uid(),'dataset_import',dataset,jsonb_build_object('records',jsonb_array_length(records),'checksum',checksum));
  return dataset;
end;
$$;
revoke all on function public.import_dataset(text,text,jsonb,jsonb,text) from public;
grant execute on function public.import_dataset(text,text,jsonb,jsonb,text) to authenticated;

create function public.set_user_role(target_id uuid,new_role text) returns void language plpgsql security definer set search_path='' as $$
begin
  -- Serializes role changes so concurrent demotions cannot remove the final administrator.
  perform pg_advisory_xact_lock(1720241124);
  if not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
  if new_role not in ('operator','administrator') then raise exception 'Invalid role'; end if;
  if new_role='operator' and exists(select 1 from public.profiles where id=target_id and role='administrator') and (select count(*) from public.profiles where role='administrator')<=1 then raise exception 'Cannot demote the last administrator'; end if;
  update public.profiles set role=new_role where id=target_id;
  if not found then raise exception 'Profile not found'; end if;
  insert into public.audit_events(actor_id,action,entity_id,details) values(auth.uid(),'set_user_role',target_id,jsonb_build_object('role',new_role));
end;
$$;
revoke all on function public.set_user_role(uuid,text) from public;
grant execute on function public.set_user_role(uuid,text) to authenticated;
commit;
