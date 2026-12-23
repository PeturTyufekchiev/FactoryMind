-- Every member of an approved company can add a shift, not only administrators.
-- The server writes the row itself from checked numbers: a member never sends
-- CSV text, because one unreadable row would hide the factory for everyone.
-- Publish together with the site build that has the short shift form.
begin;

create function public.add_shift(
  p_workspace uuid,
  p_date date,
  p_shift text,
  p_planned_minutes numeric,
  p_speed numeric,
  p_total integer,
  p_scrap integer default 0,
  p_stop_minutes numeric default 0,
  -- why and where the line stood, one tap each; empty = not said
  p_reason text default '',
  p_machine text default '',
  -- true once the member confirmed a second record for the same date and shift
  p_again boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor_role text := private.business_role(p_workspace);
  company record;
  file jsonb;
  body text;
  header text[];
  day text;
  person text;
  running numeric;
  ideal numeric;
  availability numeric;
  performance numeric;
  quality numeric;
  title text;
  new_row text;
  stops jsonb;
  stop_body text;
  stop_row text;
  changed jsonb;
  rev integer;
begin
  if actor_role is null then
    raise exception 'Company member required' using errcode = '42501';
  end if;
  -- The same limits as evaluateShift in src/domain/manual-entry.ts. NaN and
  -- infinity sort above every number, so the upper limits refuse them too.
  if p_date is null or p_date < date '2000-01-01' or p_date > current_date + 1
    or p_shift is null or p_shift not in ('', 'A', 'B', 'C')
    or p_planned_minutes is null or p_planned_minutes <= 0 or p_planned_minutes > 1440
    or p_speed is null or p_speed <= 0 or p_speed > 100000
    or p_total is null or p_total < 0
    or p_scrap is null or p_scrap < 0 or p_scrap > p_total
    or p_stop_minutes is null or p_stop_minutes < 0 or p_stop_minutes > p_planned_minutes
    or p_reason is null or p_reason not in ('', 'FAILURE', 'MATERIAL', 'CHANGEOVER', 'QUALITY', 'CLEANING', 'OPERATIONAL')
    or p_machine is null
  then
    raise exception 'Invalid shift values' using errcode = '22023';
  end if;

  -- Two phones saving together wait for each other here, so neither is lost.
  select slug, profile, csv_files into company
  from public.business_workspaces where id = p_workspace for update;
  if p_machine <> '' and not exists (
    select 1 from jsonb_array_elements(company.profile#>'{baseline,machines}') m
    where m->>'name' = p_machine
  ) then
    raise exception 'Invalid shift values' using errcode = '22023';
  end if;
  file := company.csv_files->'beforeOee';
  body := coalesce(file->>'text', '');
  if btrim(body, E' \r\n\t') = '' then
    -- A company still on the shipped example set would lose it to a single row.
    if company.slug not like 'firm-%' then
      raise exception 'Administrator must add the first shift' using errcode = '55000';
    end if;
    body := 'shiftDate,OEE,Availability,Performance,Quality,Sumof goodProductionTimeSec,Sum of slowProductionTimeSec,Sumof plannedTime,Sumof idealProductionQuantity,Sum of plannedStopsTimeSec,Sum of unplannedStopsTimeSec,Sum of goodQty,Sum of totalQty,ShiftName' || E'\r\n';
    file := jsonb_build_object('name', 'въведени-смени.csv');
  end if;

  select array_agg(btrim(h, E' "\r\t\uFEFF') order by n) into header
  from unnest(string_to_array(split_part(body, E'\n', 1), ',')) with ordinality as t(h, n);
  if not header && array['shiftDate'] or not header && array['Sum of totalQty'] then
    raise exception 'Unsupported shift file' using errcode = '55000';
  end if;
  if not header && array['ShiftName'] then
    if position('"' in body) > 0 then
      raise exception 'Unsupported shift file' using errcode = '55000';
    end if;
    body := regexp_replace(rtrim(body, E'\r\n'), '\r?\n', E',\r\n', 'g') || E',\r\n';
    body := regexp_replace(body, '^([^\r\n]*),', '\1,ShiftName');
    header := header || 'ShiftName'::text;
  end if;
  if right(body, 1) <> E'\n' then body := body || E'\r\n'; end if;

  select left(btrim(regexp_replace(coalesce(p.display_name, ''), '[",;·[:cntrl:][:space:]]+', ' ', 'g')), 60)
  into person from public.profiles p where p.id = auth.uid();
  title := rtrim('Смяна ' || p_shift) || ' · ' || coalesce(nullif(person, ''), 'Оператор');
  day := to_char(p_date, 'FMMM/FMDD/YYYY');
  running := p_planned_minutes - p_stop_minutes;
  ideal := p_speed * running;
  availability := running / p_planned_minutes;
  performance := case when ideal > 0 then p_total / ideal else 0 end;
  quality := case when p_total > 0 then (p_total - p_scrap)::numeric / p_total else 0 end;

  select string_agg(case
    when h = 'shiftDate' then day
    when h = 'OEE' then round(availability * performance * quality, 6)::text
    when h = 'Availability' then round(availability, 6)::text
    when h = 'Performance' then round(performance, 6)::text
    when h = 'Quality' then round(quality, 6)::text
    when h in ('Sumof goodProductionTimeSec', 'Sum of goodProdction') then round(running * 60)::text
    when h in ('Sum of slowProductionTimeSec', 'Sum of slowProduction') then '0'
    when h in ('Sumof plannedTime', 'Sum of plannedTime') then round(p_planned_minutes * 60)::text
    when h in ('Sumof idealProductionQuantity', 'Sum of idealQty') then trim_scale(round(ideal, 3))::text
    when h = 'Sum of plannedStopsTimeSec' then '0'
    when h = 'Sum of unplannedStopsTimeSec' then round(p_stop_minutes * 60)::text
    when h = 'Sum of goodQty' then (p_total - p_scrap)::text
    when h = 'Sum of totalQty' then p_total::text
    when h = 'FactoryId' then company.slug
    when h = 'ShiftName' then title
    else '' end, ',' order by n) into new_row
  from unnest(header) with ordinality as t(h, n);

  -- A phone that lost the answer sends the same shift again: nothing to add.
  if position(E'\n' || new_row || E'\r\n' in body) > 0 then
    return jsonb_build_object('added', false, 'files', '{}'::jsonb,
      'revision', (select revision from public.business_workspaces where id = p_workspace));
  end if;
  -- shortcut: sees earlier records only in files whose first column is the
  -- date, as the app writes them; read the columns when others need it.
  if not p_again and exists (
    select 1 from regexp_split_to_table(body, '\r?\n') line
    where starts_with(line, day || ',')
      and (p_shift = '' or position('Смяна ' || p_shift in line) > 0)
  ) then
    raise exception 'Shift already entered' using errcode = '23505';
  end if;

  changed := jsonb_build_object('beforeOee',
    file || jsonb_build_object('text', body || new_row || E'\r\n'));

  if p_reason <> '' and p_stop_minutes > 0 then
    stops := company.csv_files->'beforeDowntime';
    stop_body := coalesce(stops->>'text', '');
    if btrim(stop_body, E' \r\n\t') = '' then
      stop_body := 'Date,Productcode,StopGroup,Stop,StopType,StopLocation,ExtraText,StopStartTime,StopEndTime,StopDuration(min)' || E'\r\n';
      stops := jsonb_build_object('name', 'въведени-престои.csv');
    end if;
    if right(stop_body, 1) <> E'\n' then stop_body := stop_body || E'\r\n'; end if;
    -- The person knows the minutes of the whole shift, not the clock. Equal
    -- times mean "hour not known"; the app shows no hour and replays nothing.
    select string_agg('"' || replace(case
      when h = 'Date' then day
      when h in ('Productcode', 'Product code') then coalesce(nullif(company.profile->>'product', ''), '-')
      when h in ('StopGroup', 'Stop group') then p_reason
      when h = 'Stop' then case p_reason
        when 'FAILURE' then 'Повреда' when 'MATERIAL' then 'Липса на материал'
        when 'CHANGEOVER' then 'Настройка' when 'QUALITY' then 'Проблем с качеството'
        when 'CLEANING' then 'Почистване' else 'Друго' end
      when h in ('StopType', 'Stop type') then 'Unplanned'
      when h in ('StopLocation', 'Stop Location') then coalesce(nullif(p_machine, ''), '-')
      when h in ('ExtraText', 'Extra text') then title
      when h in ('StopStartTime', 'Stop start time', 'StopEndTime', 'Stop end time')
        then to_char(p_date, 'YYYY-MM-DD') || ' 00:00'
      when h in ('StopDuration(min)', 'Stop duration (min) (TTR)') then trim_scale(p_stop_minutes)::text
      when h = 'FactoryId' then company.slug
      else '' end, '"', '""') || '"', ',' order by n) into stop_row
    from (
      select btrim(v, E' "\r\t\uFEFF') as h, n
      from unnest(string_to_array(split_part(stop_body, E'\n', 1), ',')) with ordinality as c(v, n)
    ) as t;
    changed := changed || jsonb_build_object('beforeDowntime',
      stops || jsonb_build_object('text', stop_body || stop_row || E'\r\n'));
  end if;

  update public.business_workspaces
  set csv_files = csv_files || changed,
      revision = revision + 1, updated_at = now()
  where id = p_workspace returning revision into rev;
  insert into public.audit_events(actor_id, action, entity_id, details)
  values (auth.uid(), 'shift_added', p_workspace, jsonb_build_object(
    'role', actor_role, 'date', p_date, 'shift', p_shift, 'total', p_total,
    'scrap', p_scrap, 'stop_minutes', p_stop_minutes, 'reason', p_reason, 'machine', p_machine));
  return jsonb_build_object('added', true, 'files', changed, 'revision', rev);
end $$;
revoke all on function public.add_shift(uuid,date,text,numeric,numeric,integer,integer,numeric,text,text,boolean) from public, anon;
grant execute on function public.add_shift(uuid,date,text,numeric,numeric,integer,integer,numeric,text,text,boolean) to authenticated;
commit;
