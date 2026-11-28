-- Validation hardening. No new read/write permissions.
begin;
alter table public.spare_parts add constraint stock_finite check(quantity<1000000000000 and minimum<1000000000000);
alter table public.part_prices add constraint price_finite check(unit_price<1000000000000);
alter table public.stock_movements add constraint movement_finite check(abs(quantity)<1000000000000);
alter table public.part_reservations add constraint reservation_finite check(quantity<1000000000000);
alter table public.purchase_requests add constraint purchase_quantity_finite check(quantity<1000000000000);
alter table public.asset_observations add constraint observation_finite check(value<1000000000000);
alter table public.work_orders add constraint work_hours_finite check((labor_hours is null or labor_hours<1000000000) and (duration_hours is null or duration_hours<1000000000));
alter table public.maintenance_costs add constraint cost_finite check((parts is null or parts<1000000000000) and (labor is null or labor<1000000000000) and (external is null or external<1000000000000) and (transport is null or transport<1000000000000) and (extra is null or extra<1000000000000) and (estimated_loss is null or estimated_loss<1000000000000));
create function private.asset_alert_config_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not private.business_member(new.workspace_id,true) and ((new.data->'warningDays') is distinct from (old.data->'warningDays') or (new.data->'warrantyWarningDays') is distinct from (old.data->'warrantyWarningDays')) then raise exception 'Only administrator configures notification intervals' using errcode='42501';end if;
 return new;
end;$$;
revoke all on function private.asset_alert_config_guard() from public;
create trigger asset_alert_config_guard before update of data on public.asset_passports for each row execute function private.asset_alert_config_guard();
create or replace function public.complete_work_order(p_job uuid,p_used jsonb,p_hours numeric,p_duration numeric,p_cause text,p_solution text) returns void language plpgsql security definer set search_path='' as $$
declare j public.work_orders;p public.spare_parts;key text;qty numeric;reserved numeric;cost numeric:=0;known boolean:=true;price public.part_prices;currency_value text;rate numeric;snapshot jsonb:='[]';
begin
 select * into j from public.work_orders where id=p_job for update;
 if not coalesce(private.am_editor(j.workspace_id),false) then raise exception 'Editor required' using errcode='42501';end if;
 if j.status='completed' then return;end if;
 if j.status='cancelled' or p_cause is null or p_solution is null or p_used is null or p_hours is null or p_duration is null or p_hours<0 or p_duration<0 or length(trim(p_cause))=0 or length(trim(p_solution))=0 or jsonb_typeof(p_used)<>'object' then raise exception 'Invalid repair completion';end if;
 select coalesce(data->>'currency','EUR'),(data->>'laborRate')::numeric into currency_value,rate from public.asset_finance where asset_id=j.asset_id;currency_value:=coalesce(currency_value,'EUR');
 if exists(select 1 from public.maintenance_costs where job_id=p_job and currency<>currency_value) then raise exception 'Repair currency differs from asset currency';end if;
 for key in select jsonb_object_keys(p_used) order by 1 loop
  qty:=(p_used->>key)::numeric;if qty is null or qty<0 then raise exception 'Invalid used quantity';end if;
  select * into p from public.spare_parts where id=key::uuid for update;
  if p.id is null or p.workspace_id<>j.workspace_id then raise exception 'Foreign part';end if;
  if cardinality(p.compatible_assets)>0 and not j.asset_id=any(p.compatible_assets) then raise exception 'Incompatible part';end if;
  select coalesce(sum(quantity),0) into reserved from public.part_reservations where part_id=p.id and job_id<>p_job;
  if p.quantity-reserved<qty then raise exception 'Insufficient stock to finish repair';end if;
  if qty>0 then
   update public.spare_parts set quantity=quantity-qty where id=p.id;
   insert into public.stock_movements(request_id,part_id,job_id,quantity,reason,created_by) values(gen_random_uuid(),p.id,p_job,-qty,'Used in completed repair',auth.uid());
   select * into price from public.part_prices where part_id=p.id;
   if price.unit_price is null or price.currency<>currency_value then known:=false;else cost:=cost+qty*price.unit_price;end if;
   snapshot:=snapshot||jsonb_build_array(jsonb_build_object('part',p.id,'name',p.name,'quantity',qty,'unitPrice',price.unit_price,'currency',price.currency));
  end if;
 end loop;
 delete from public.part_reservations where job_id=p_job;
 update public.work_orders set status='completed',completed_at=now(),labor_hours=p_hours,duration_hours=p_duration,final_cause=p_cause,solution=p_solution,confirmed_by=auth.uid() where id=p_job;
 insert into public.maintenance_costs(job_id,currency,parts,labor,parts_snapshot) values(p_job,currency_value,case when known then cost end,case when p_hours=0 then 0 when rate is not null then p_hours*rate end,snapshot)
 on conflict(job_id) do update set parts=excluded.parts,labor=excluded.labor,parts_snapshot=excluded.parts_snapshot;
 if j.type='preventive' then update public.asset_passports set data=data||jsonb_build_object('lastServiceDate',current_date::text,'lastServiceHours',data->'hours')||(case when j.recurrence_days is not null then jsonb_build_object('nextService',(current_date+j.recurrence_days)::text) else '{}'::jsonb end),revision=revision+1 where id=j.asset_id;end if;
 if j.recurrence_days is not null then insert into public.work_orders(workspace_id,asset_id,type,title,description,assignee_id,due_at,priority,status,recurrence_days,created_by) values(j.workspace_id,j.asset_id,j.type,j.title,j.description,j.assignee_id,coalesce(j.due_at,now())+make_interval(days=>j.recurrence_days),j.priority,'planned',j.recurrence_days,auth.uid());end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'work_order_completed',p_job);
end;$$;
create or replace function public.set_job_costs(p_job uuid,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare w uuid; j public.work_orders; old_currency text;
begin
 select * into j from public.work_orders where id=p_job for update; w:=j.workspace_id;
 if not coalesce(private.business_member(w,true),false) then raise exception 'Finance requires admin' using errcode='42501';end if;
 select currency into old_currency from public.maintenance_costs where job_id=p_job;
 if j.status='completed' and old_currency is not null and old_currency<>coalesce(p_data->>'currency','EUR') then raise exception 'Completed repair currency cannot change';end if;
 insert into public.maintenance_costs(job_id,currency,external,transport,extra,estimated_loss) values(p_job,coalesce(p_data->>'currency','EUR'),(p_data->>'external')::numeric,(p_data->>'transport')::numeric,(p_data->>'extra')::numeric,(p_data->>'estimated_loss')::numeric)
 on conflict(job_id) do update set currency=excluded.currency,external=excluded.external,transport=excluded.transport,extra=excluded.extra,estimated_loss=excluded.estimated_loss;
end;$$;
commit;
