-- A finished service is not announced as overdue because of the date it was planned for.
begin;

create or replace function private.refresh_maintenance_alerts(p_workspace uuid default null) returns integer language plpgsql security definer set search_path='' as $$
declare a public.asset_passports;part public.spare_parts;j public.work_orders;due date;last_service date;days integer;lead integer;total integer:=0;affected integer;available numeric;remaining_hours numeric;
begin
 for a in select * from public.asset_passports where active and (p_workspace is null or workspace_id=p_workspace) loop
  due:=nullif(a.data->>'nextService','')::date;last_service:=nullif(a.data->>'lastServiceDate','')::date;days:=nullif(a.data->>'serviceDays','')::numeric::integer;
  -- As in the app: a date the last service has already passed was served by it.
  if due is null or due<=last_service then due:=case when days>0 then last_service+days end;end if;
  if due is not null then
   days:=due-current_date;
   select min(x::integer) into lead from jsonb_array_elements_text(coalesce(a.data->'warningDays','[30,14,7,1]')) x where x::integer>=greatest(days,0);
   if days<0 or lead is not null then
    insert into public.maintenance_notifications(workspace_id,asset_id,category,title,priority,dedup_key)
    values(a.workspace_id,a.id,'service',a.name||': профилактика '||due::text,case when days<0 then 'high' when days<=1 then 'high' else 'medium' end,'service:'||a.id||':'||due||':'||case when days<0 then 'overdue' else lead::text end) on conflict(dedup_key) do nothing;
    get diagnostics affected=row_count;total:=total+affected;
   end if;
  end if;
  due:=nullif(a.data->>'warrantyEnd','')::date;
  if due is not null then
   days:=due-current_date;
   select min(x::integer) into lead from jsonb_array_elements_text(coalesce(a.data->'warrantyWarningDays','[90,60,30,7]')) x where x::integer>=greatest(days,0);
   if days<0 or lead is not null then
    insert into public.maintenance_notifications(workspace_id,asset_id,category,title,priority,dedup_key)
    values(a.workspace_id,a.id,'warranty',a.name||': гаранция до '||due::text,case when days<0 then 'high' else 'medium' end,'warranty:'||a.id||':'||due||':'||case when days<0 then 'expired' else lead::text end) on conflict(dedup_key) do nothing;
   end if;
  end if;
  if nullif(a.data->>'serviceHours','')::numeric>0 and a.data->>'hours' is not null then
   remaining_hours:=(a.data->>'serviceHours')::numeric+coalesce((a.data->>'lastServiceHours')::numeric,0)-(a.data->>'hours')::numeric;
   if remaining_hours<=0 then insert into public.maintenance_notifications(workspace_id,asset_id,category,title,priority,dedup_key) values(a.workspace_id,a.id,'hours',a.name||': достигнат сервизен интервал по часове','high','hours:'||a.id||':'||coalesce(a.data->>'lastServiceHours','0')||':'||(a.data->>'serviceHours')) on conflict(dedup_key) do nothing;end if;
  end if;
 end loop;
 for part in select * from public.spare_parts where p_workspace is null or workspace_id=p_workspace loop
  select part.quantity-coalesce(sum(quantity),0) into available from public.part_reservations where part_id=part.id;
  if available<=part.minimum then insert into public.maintenance_notifications(workspace_id,part_id,category,title,priority,dedup_key) values(part.workspace_id,part.id,'stock',part.name||': свободна наличност '||available,case when available=0 then 'high' else 'medium' end,'stock:'||part.id||':'||available||':'||part.minimum) on conflict(dedup_key) do nothing;end if;
 end loop;
 for j in select * from public.work_orders where status not in ('completed','cancelled') and (p_workspace is null or workspace_id=p_workspace) loop
  insert into public.maintenance_notifications(workspace_id,asset_id,job_id,category,title,priority,dedup_key) values(j.workspace_id,j.asset_id,j.id,'task','Задача #'||j.number||': '||j.title,j.priority,'task:'||j.id||':'||coalesce(j.assignee_id::text,'unassigned')) on conflict(dedup_key) do nothing;
  if j.due_at<now() then insert into public.maintenance_notifications(workspace_id,asset_id,job_id,category,title,priority,dedup_key) values(j.workspace_id,j.asset_id,j.id,'overdue','Просрочена задача #'||j.number,'high','overdue:'||j.id||':'||j.due_at::text) on conflict(dedup_key) do nothing;end if;
 end loop;
 return total;
end;$$;

commit;
