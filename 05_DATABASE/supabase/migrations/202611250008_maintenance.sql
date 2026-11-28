begin;
create table public.asset_incidents(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 asset_id uuid not null references public.asset_passports(id) on delete cascade,
 occurred_at timestamptz not null,code text not null default '',description text not null check(length(description) between 1 and 4000),symptoms text not null default '',severity text not null check(severity in ('low','medium','high','critical')),
 notes text not null default '',photo text,created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now()
);
create table public.work_orders(
 id uuid primary key default gen_random_uuid(),number bigint generated always as identity unique,
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 asset_id uuid not null references public.asset_passports(id) on delete cascade,
 incident_id uuid references public.asset_incidents(id) on delete set null,
 type text not null check(type in ('repair','preventive','inspection')),title text not null check(length(title) between 1 and 200),description text not null default '',
 assignee_id uuid references public.profiles(id) on delete set null,
 due_at timestamptz,start_at timestamptz,
 priority text not null check(priority in ('low','medium','high','critical')),
 status text not null default 'new' check(status in ('new','planned','progress','parts','external','completed','cancelled')),
 recurrence_days integer check(recurrence_days between 1 and 3650),
 notes text not null default '',final_cause text,solution text,labor_hours numeric check(labor_hours>=0),duration_hours numeric check(duration_hours>=0),
 created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now(),completed_at timestamptz,confirmed_by uuid references public.profiles(id) on delete set null
);
create table public.spare_parts(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 name text not null,catalogue text not null,manufacturer text not null default '',category text not null default '',compatible_assets uuid[] not null default '{}',
 quantity numeric not null default 0 check(quantity>=0),minimum numeric not null default 0 check(minimum>=0),supplier text not null default '',contact text not null default '',lead_days integer check(lead_days>=0),location text not null default '',photo text,
 unique(workspace_id,catalogue)
);
create table public.part_prices(part_id uuid primary key references public.spare_parts(id) on delete cascade,unit_price numeric not null check(unit_price>=0),currency text not null default 'EUR' check(currency~'^[A-Z]{3}$'));
create table public.stock_movements(
 id uuid primary key default gen_random_uuid(),request_id uuid not null unique,part_id uuid not null references public.spare_parts(id) on delete cascade,
 job_id uuid references public.work_orders(id) on delete set null,quantity numeric not null check(quantity<>0),reason text not null,created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now()
);
create table public.part_reservations(job_id uuid not null references public.work_orders(id) on delete cascade,part_id uuid not null references public.spare_parts(id) on delete cascade,quantity numeric not null check(quantity>0),primary key(job_id,part_id));
create table public.maintenance_costs(
 job_id uuid primary key references public.work_orders(id) on delete cascade,currency text not null default 'EUR' check(currency~'^[A-Z]{3}$'),
 parts numeric check(parts>=0),labor numeric check(labor>=0),external numeric check(external>=0),transport numeric check(transport>=0),extra numeric check(extra>=0),estimated_loss numeric check(estimated_loss>=0),
 parts_snapshot jsonb not null default '[]'
);
create table public.asset_observations(
 id uuid primary key default gen_random_uuid(),asset_id uuid not null references public.asset_passports(id) on delete cascade,
 measured_at timestamptz not null,metric text not null check(metric in ('hours','temperature','vibration','energy','speed')),value numeric not null check(value>=0),unit text not null,source text not null check(length(source)>0),created_by uuid references public.profiles(id) on delete set null
);
create table public.maintenance_knowledge(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.business_workspaces(id) on delete cascade,job_id uuid references public.work_orders(id) on delete set null,
 manufacturer text not null,model text not null,code text not null default '',category text not null default '',symptoms text not null,cause text not null,solution text not null,
 confirmed boolean not null default false,confirmed_by uuid references public.profiles(id) on delete set null,confirmed_at timestamptz,created_at timestamptz not null default now()
);
create table public.knowledge_votes(knowledge_id uuid not null references public.maintenance_knowledge(id) on delete cascade,user_id uuid not null references public.profiles(id) on delete cascade,helpful boolean not null,primary key(knowledge_id,user_id));
create table public.maintenance_notifications(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 asset_id uuid references public.asset_passports(id) on delete cascade,part_id uuid references public.spare_parts(id) on delete cascade,job_id uuid references public.work_orders(id) on delete cascade,
 category text not null,title text not null,priority text not null,dedup_key text not null unique,created_at timestamptz not null default now()
);
create table public.notification_reads(notification_id uuid not null references public.maintenance_notifications(id) on delete cascade,user_id uuid not null references public.profiles(id) on delete cascade,read_at timestamptz not null default now(),primary key(notification_id,user_id));
create table public.purchase_requests(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.business_workspaces(id) on delete cascade,part_id uuid not null references public.spare_parts(id) on delete cascade,
 quantity numeric not null check(quantity>0),expected_at date,status text not null default 'requested' check(status in ('requested','approved','ordered','received','cancelled')),note text not null default '',created_at timestamptz not null default now(),created_by uuid references public.profiles(id) on delete set null
);
-- Company scoped reads; no client writes. Financial rows are admin only.
do $$declare t text;begin
 foreach t in array array['asset_incidents','work_orders','spare_parts','maintenance_knowledge','maintenance_notifications','purchase_requests'] loop
  execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);
  execute format('create policy company_read on public.%I for select to authenticated using(private.business_member(workspace_id))',t);
 end loop;
 foreach t in array array['part_prices','stock_movements','part_reservations','maintenance_costs','asset_observations','knowledge_votes','notification_reads'] loop
  execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
create policy price_admin on public.part_prices for select to authenticated using(exists(select 1 from public.spare_parts p where p.id=part_id and private.business_member(p.workspace_id,true)));
create policy movement_read on public.stock_movements for select to authenticated using(exists(select 1 from public.spare_parts p where p.id=part_id and private.business_member(p.workspace_id)));
create policy reservation_read on public.part_reservations for select to authenticated using(exists(select 1 from public.work_orders j where j.id=job_id and private.business_member(j.workspace_id)));
create policy cost_admin on public.maintenance_costs for select to authenticated using(exists(select 1 from public.work_orders j where j.id=job_id and private.business_member(j.workspace_id,true)));
create policy observation_read on public.asset_observations for select to authenticated using(exists(select 1 from public.asset_passports a where a.id=asset_id and private.business_member(a.workspace_id)));
create policy vote_read on public.knowledge_votes for select to authenticated using(exists(select 1 from public.maintenance_knowledge k where k.id=knowledge_id and private.business_member(k.workspace_id)));
create policy read_self on public.notification_reads for select to authenticated using(user_id=auth.uid());
create index work_orders_workspace_due on public.work_orders(workspace_id,due_at);
create index incidents_asset_date on public.asset_incidents(asset_id,occurred_at);
create index observations_asset_date on public.asset_observations(asset_id,measured_at);
create index notifications_workspace_date on public.maintenance_notifications(workspace_id,created_at);
create function public.register_asset_incident(p_asset uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid;i uuid;
begin
 select workspace_id into w from public.asset_passports where id=p_asset and active;
 if not coalesce(private.business_member(w),false) then raise exception 'Member required' using errcode='42501';end if;
 if length(p_data->>'description')>4000 or length(coalesce(p_data->>'symptoms',''))>8000 or length(coalesce(p_data->>'notes',''))>8000 or length(coalesce(p_data->>'code',''))>100 or octet_length(p_data::text)>250000 then raise exception 'Incident too large';end if;
 if p_data->>'photo' is not null and p_data->>'photo' !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$' then raise exception 'PNG photo required';end if;
 insert into public.asset_incidents(workspace_id,asset_id,occurred_at,code,description,symptoms,severity,notes,photo,created_by)
 values(w,p_asset,(p_data->>'occurred_at')::timestamptz,coalesce(p_data->>'code',''),p_data->>'description',coalesce(p_data->>'symptoms',''),p_data->>'severity',coalesce(p_data->>'notes',''),p_data->>'photo',auth.uid()) returning id into i;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'asset_incident_registered',i);
 return i;
end;$$;
create function public.save_work_order(p_workspace uuid,p_data jsonb,p_id uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid:=(p_data->>'asset_id')::uuid; assigned uuid:=nullif(p_data->>'assignee_id','')::uuid; incident uuid:=nullif(p_data->>'incident_id','')::uuid;j uuid:=p_id;
begin
 if not coalesce(private.am_editor(p_workspace),false) then raise exception 'Editor required' using errcode='42501';end if;
 if not exists(select 1 from public.asset_passports where id=a and workspace_id=p_workspace) then raise exception 'Foreign asset';end if;
 if assigned is not null and not exists(select 1 from public.business_members where workspace_id=p_workspace and user_id=assigned) and not exists(select 1 from public.business_portfolio_access pa join public.business_workspaces b on b.owner_id=pa.owner_id where b.id=p_workspace and pa.viewer_id=assigned) then raise exception 'Foreign assignee';end if;
 if incident is not null and not exists(select 1 from public.asset_incidents where id=incident and asset_id=a and workspace_id=p_workspace) then raise exception 'Foreign incident';end if;
 if coalesce(p_data->>'status','new') not in ('new','planned','progress','parts','external','cancelled') or octet_length(p_data::text)>20000 then raise exception 'Invalid task status or size';end if;
 if nullif(p_data->>'start_at','')::timestamptz>nullif(p_data->>'due_at','')::timestamptz then raise exception 'Start must precede due date';end if;
 if p_id is null then
  insert into public.work_orders(workspace_id,asset_id,incident_id,type,title,description,assignee_id,due_at,start_at,priority,status,notes,recurrence_days,created_by)
  values(p_workspace,a,incident,p_data->>'type',p_data->>'title',coalesce(p_data->>'description',''),assigned,nullif(p_data->>'due_at','')::timestamptz,nullif(p_data->>'start_at','')::timestamptz,p_data->>'priority',coalesce(p_data->>'status','new'),coalesce(p_data->>'notes',''),nullif(p_data->>'recurrence_days','')::integer,auth.uid()) returning id into j;
 else
  perform id from public.work_orders where id=p_id and workspace_id=p_workspace and status not in ('completed','cancelled') for update;
  if not found then raise exception 'Task closed or missing';end if;
  update public.work_orders set title=p_data->>'title',description=coalesce(p_data->>'description',''),assignee_id=assigned,due_at=nullif(p_data->>'due_at','')::timestamptz,start_at=nullif(p_data->>'start_at','')::timestamptz,priority=p_data->>'priority',status=coalesce(p_data->>'status','new'),notes=coalesce(p_data->>'notes',''),recurrence_days=nullif(p_data->>'recurrence_days','')::integer where id=p_id;
 end if;
 if p_data->>'status'='cancelled' then delete from public.part_reservations where job_id=j;end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'work_order_saved',j);
 return j;
end;$$;
create function public.save_spare_part(p_workspace uuid,p_data jsonb,p_id uuid default null,p_price numeric default null,p_currency text default 'EUR') returns uuid language plpgsql security definer set search_path='' as $$
declare part uuid:=p_id;compat uuid[];
begin
 if not coalesce(private.am_editor(p_workspace),false) then raise exception 'Editor required' using errcode='42501';end if;
 if p_price is not null and not private.business_member(p_workspace,true) then raise exception 'Finance requires admin' using errcode='42501';end if;
 if octet_length(p_data::text)>250000 then raise exception 'Part data too large';end if;
 select coalesce(array_agg(x::uuid),'{}') into compat from jsonb_array_elements_text(coalesce(p_data->'compatible_assets','[]')) x;
 if exists(select 1 from unnest(compat) x where not exists(select 1 from public.asset_passports a where a.id=x and a.workspace_id=p_workspace)) then raise exception 'Foreign compatible machine';end if;
 if p_id is null then
  insert into public.spare_parts(workspace_id,name,catalogue,manufacturer,category,compatible_assets,minimum,supplier,contact,lead_days,location,photo)
  values(p_workspace,p_data->>'name',p_data->>'catalogue',coalesce(p_data->>'manufacturer',''),coalesce(p_data->>'category',''),compat,coalesce((p_data->>'minimum')::numeric,0),coalesce(p_data->>'supplier',''),coalesce(p_data->>'contact',''),nullif(p_data->>'lead_days','')::integer,coalesce(p_data->>'location',''),p_data->>'photo') returning id into part;
 else
  update public.spare_parts set name=p_data->>'name',catalogue=p_data->>'catalogue',manufacturer=coalesce(p_data->>'manufacturer',''),category=coalesce(p_data->>'category',''),compatible_assets=compat,minimum=coalesce((p_data->>'minimum')::numeric,0),supplier=coalesce(p_data->>'supplier',''),contact=coalesce(p_data->>'contact',''),lead_days=nullif(p_data->>'lead_days','')::integer,location=coalesce(p_data->>'location',''),photo=p_data->>'photo' where id=p_id and workspace_id=p_workspace;
  if not found then raise exception 'Part missing';end if;
 end if;
 if p_price is not null then insert into public.part_prices values(part,p_price,p_currency) on conflict(part_id) do update set unit_price=excluded.unit_price,currency=excluded.currency;end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'spare_part_saved',part);return part;
end;$$;
create function public.move_spare_part(p_part uuid,p_quantity numeric,p_reason text,p_request uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.spare_parts;reserved numeric;
begin
 select * into p from public.spare_parts where id=p_part for update;
 if not coalesce(private.am_editor(p.workspace_id),false) then raise exception 'Editor required' using errcode='42501';end if;
 if exists(select 1 from public.stock_movements where request_id=p_request) then return;end if;
 if p_quantity is null or p_quantity=0 or abs(p_quantity)>1000000000 or p_reason is null or length(trim(p_reason))<1 then raise exception 'Invalid movement';end if;
 select coalesce(sum(quantity),0) into reserved from public.part_reservations where part_id=p_part;
 if p.quantity+p_quantity<reserved then raise exception 'Insufficient unreserved stock';end if;
 update public.spare_parts set quantity=quantity+p_quantity where id=p_part;
 insert into public.stock_movements(request_id,part_id,quantity,reason,created_by) values(p_request,p_part,p_quantity,p_reason,auth.uid());
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'stock_moved',p_part);
end;$$;
create function public.reserve_job_part(p_job uuid,p_part uuid,p_quantity numeric) returns void language plpgsql security definer set search_path='' as $$
declare j public.work_orders;p public.spare_parts;reserved numeric;
begin
 select * into j from public.work_orders where id=p_job for update;
 if not coalesce(private.am_editor(j.workspace_id),false) then raise exception 'Editor required' using errcode='42501';end if;
 if j.status in ('completed','cancelled') then raise exception 'Task closed';end if;
 select * into p from public.spare_parts where id=p_part for update;
 if p.workspace_id<>j.workspace_id or p.id is null then raise exception 'Foreign part';end if;
 if cardinality(p.compatible_assets)>0 and not j.asset_id=any(p.compatible_assets) then raise exception 'Part incompatible with machine';end if;
 if p_quantity is null or p_quantity<0 then raise exception 'Invalid reservation';end if;
 select coalesce(sum(quantity),0) into reserved from public.part_reservations where part_id=p_part and job_id<>p_job;
 if p.quantity-reserved<p_quantity then raise exception 'Insufficient stock';end if;
 delete from public.part_reservations where job_id=p_job and part_id=p_part;
 if p_quantity>0 then insert into public.part_reservations values(p_job,p_part,p_quantity);end if;
end;$$;
create function public.set_job_costs(p_job uuid,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.work_orders where id=p_job;
 if not coalesce(private.business_member(w,true),false) then raise exception 'Finance requires admin' using errcode='42501';end if;
 insert into public.maintenance_costs(job_id,currency,external,transport,extra,estimated_loss) values(p_job,coalesce(p_data->>'currency','EUR'),(p_data->>'external')::numeric,(p_data->>'transport')::numeric,(p_data->>'extra')::numeric,(p_data->>'estimated_loss')::numeric)
 on conflict(job_id) do update set currency=excluded.currency,external=excluded.external,transport=excluded.transport,extra=excluded.extra,estimated_loss=excluded.estimated_loss;
end;$$;
create function public.complete_work_order(p_job uuid,p_used jsonb,p_hours numeric,p_duration numeric,p_cause text,p_solution text) returns void language plpgsql security definer set search_path='' as $$
declare j public.work_orders;p public.spare_parts;key text;qty numeric;reserved numeric;cost numeric:=0;known boolean:=true;price public.part_prices;currency_value text;rate numeric;snapshot jsonb:='[]';
begin
 select * into j from public.work_orders where id=p_job for update;
 if not coalesce(private.am_editor(j.workspace_id),false) then raise exception 'Editor required' using errcode='42501';end if;
 if j.status='completed' then return;end if;
 if j.status='cancelled' or p_hours is null or p_duration is null or p_hours<0 or p_duration<0 or length(trim(p_cause))=0 or length(trim(p_solution))=0 or jsonb_typeof(p_used)<>'object' then raise exception 'Invalid repair completion';end if;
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
create function public.record_asset_observation(p_asset uuid,p_metric text,p_value numeric,p_unit text,p_source text,p_date timestamptz) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;old_hours numeric;
begin
 select workspace_id,(data->>'hours')::numeric into w,old_hours from public.asset_passports where id=p_asset for update;
 if not coalesce(private.business_member(w),false) then raise exception 'Member required' using errcode='42501';end if;
 if p_metric='hours' and p_value<coalesce(old_hours,0) then raise exception 'Operating hours cannot decrease';end if;
 insert into public.asset_observations(asset_id,measured_at,metric,value,unit,source,created_by) values(p_asset,p_date,p_metric,p_value,p_unit,p_source,auth.uid());
 if p_metric='hours' then update public.asset_passports set data=data||jsonb_build_object('hours',p_value),revision=revision+1 where id=p_asset;end if;
end;$$;
create function public.publish_repair_knowledge(p_job uuid,p_code text,p_category text,p_confirmed boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare j public.work_orders;a public.asset_passports;k uuid;
begin
 select * into j from public.work_orders where id=p_job;
 if not coalesce(private.am_editor(j.workspace_id),false) or j.status<>'completed' then raise exception 'Completed repair and editor required' using errcode='42501';end if;
 select * into a from public.asset_passports where id=j.asset_id;
 if exists(select 1 from public.maintenance_knowledge where job_id=p_job) then raise exception 'Knowledge already exists for this repair';end if;
 insert into public.maintenance_knowledge(workspace_id,job_id,manufacturer,model,code,category,symptoms,cause,solution,confirmed,confirmed_by,confirmed_at)
 values(j.workspace_id,j.id,a.manufacturer,a.model,p_code,p_category,j.description,j.final_cause,j.solution,p_confirmed,case when p_confirmed then auth.uid() end,case when p_confirmed then now() end) returning id into k;return k;
end;$$;
create function public.confirm_repair_knowledge(p_id uuid,p_cause text,p_solution text) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.maintenance_knowledge where id=p_id;
 if not coalesce(private.am_editor(w),false) then raise exception 'Editor required' using errcode='42501';end if;
 if length(trim(p_cause))=0 or length(trim(p_solution))=0 then raise exception 'Cause and solution required';end if;
 update public.maintenance_knowledge set cause=p_cause,solution=p_solution,confirmed=true,confirmed_by=auth.uid(),confirmed_at=now() where id=p_id;
end;$$;
create function public.vote_repair_knowledge(p_id uuid,p_helpful boolean) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.maintenance_knowledge where id=p_id;
 if not coalesce(private.business_member(w),false) then raise exception 'Member required' using errcode='42501';end if;
 insert into public.knowledge_votes values(p_id,auth.uid(),p_helpful) on conflict(knowledge_id,user_id) do update set helpful=excluded.helpful;
end;$$;
create function public.request_spare_purchase(p_part uuid,p_quantity numeric,p_date date,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid;r uuid;
begin
 select workspace_id into w from public.spare_parts where id=p_part;
 if not coalesce(private.am_editor(w),false) then raise exception 'Editor required' using errcode='42501';end if;
 insert into public.purchase_requests(workspace_id,part_id,quantity,expected_at,note,created_by) values(w,p_part,p_quantity,p_date,p_note,auth.uid()) returning id into r;return r;
end;$$;
create function public.update_spare_purchase(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.purchase_requests where id=p_id;
 if not coalesce(private.business_member(w,true),false) then raise exception 'Admin required' using errcode='42501';end if;
 update public.purchase_requests set status=p_status where id=p_id;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'purchase_request_status_changed',p_id);
end;$$;
-- All RPC default-public privileges are closed explicitly.
do $$declare f record;begin
 for f in select oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and proname in ('register_asset_incident','save_work_order','save_spare_part','move_spare_part','reserve_job_part','set_job_costs','complete_work_order','record_asset_observation','publish_repair_knowledge','confirm_repair_knowledge','vote_repair_knowledge','request_spare_purchase','update_spare_purchase') loop
  execute format('revoke all on function %s from public',f.sig);execute format('grant execute on function %s to authenticated',f.sig);
 end loop;
end $$;
commit;
