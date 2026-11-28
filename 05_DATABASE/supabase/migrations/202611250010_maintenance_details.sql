-- Additional integration: shared team directory, technical attachments, documented price sources.
begin;
create function public.maintenance_team(p_workspace uuid) returns table(user_id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select distinct p.id,p.display_name from public.profiles p where private.business_member(p_workspace) and (
 exists(select 1 from public.business_members m where m.workspace_id=p_workspace and m.user_id=p.id) or exists(select 1 from public.business_portfolio_access a join public.business_workspaces b on b.owner_id=a.owner_id where b.id=p_workspace and a.viewer_id=p.id));
$$;
revoke all on function public.maintenance_team(uuid) from public;
grant execute on function public.maintenance_team(uuid) to authenticated;
alter table public.part_prices add column quote_url text;
alter table public.part_prices add column quote_date date;
create function public.set_part_price_source(p_part uuid,p_url text,p_date date) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.spare_parts where id=p_part;
 if not coalesce(private.business_member(w,true),false) then raise exception 'Admin required' using errcode='42501';end if;
 if p_url<>'' and p_url!~ '^https://[^ /]+/' then raise exception 'HTTPS source required';end if;
 update public.part_prices set quote_url=p_url,quote_date=p_date where part_id=p_part;
end;$$;
revoke all on function public.set_part_price_source(uuid,text,date) from public;
grant execute on function public.set_part_price_source(uuid,text,date) to authenticated;
create table public.maintenance_attachments(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 job_id uuid not null references public.work_orders(id) on delete cascade,
 title text not null check(length(title) between 1 and 180),mime text not null check(mime in ('application/pdf','image/png')),
 content text not null check(length(content)<=2796204),size_bytes integer not null check(size_bytes between 5 and 2097152),created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now()
);
alter table public.maintenance_attachments enable row level security;
revoke all on public.maintenance_attachments from anon,authenticated;
grant select on public.maintenance_attachments to authenticated;
create policy attachment_read on public.maintenance_attachments for select to authenticated using(private.business_member(workspace_id));
create function public.attach_work_order_file(p_job uuid,p_title text,p_mime text,p_content text) returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid;bytes bytea;result uuid;
begin
 select workspace_id into w from public.work_orders where id=p_job;
 if not coalesce(private.am_editor(w),false) then raise exception 'Editor required' using errcode='42501';end if;
 if p_content is null or length(p_content)>2796204 or p_content!~'^[A-Za-z0-9+/]*={0,2}$' then raise exception 'Invalid attachment';end if;
 bytes:=decode(p_content,'base64');
 if octet_length(bytes)>2097152 or not ((p_mime='application/pdf' and substring(bytes from 1 for 5)=decode('255044462d','hex')) or (p_mime='image/png' and substring(bytes from 1 for 8)=decode('89504e470d0a1a0a','hex'))) then raise exception 'PDF or PNG up to 2 MB required';end if;
 perform id from public.business_workspaces where id=w for update;
 if (select count(*) from public.maintenance_attachments where job_id=p_job)>=8 then raise exception 'Maximum 8 files per job';end if;
 if (select coalesce(sum(size_bytes),0) from public.maintenance_attachments where workspace_id=w)+octet_length(bytes)>33554432 then raise exception 'Attachment limit 32 MB per factory';end if;
 insert into public.maintenance_attachments(workspace_id,job_id,title,mime,content,size_bytes,created_by) values(w,p_job,p_title,p_mime,p_content,octet_length(bytes),auth.uid()) returning id into result;return result;
end;$$;
revoke all on function public.attach_work_order_file(uuid,text,text,text) from public;
grant execute on function public.attach_work_order_file(uuid,text,text,text) to authenticated;
-- Receiving an approved/ordered request records stock once; no external purchase is made.
create or replace function public.update_spare_purchase(p_id uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare r public.purchase_requests;
begin
 select * into r from public.purchase_requests where id=p_id for update;
 if not coalesce(private.business_member(r.workspace_id,true),false) then raise exception 'Admin required' using errcode='42501';end if;
 if r.status in ('received','cancelled') and p_status<>r.status then raise exception 'Closed purchase request';end if;
 if p_status='received' then
  if r.status not in ('approved','ordered','received') then raise exception 'Approve or order the request before receipt';end if;
  perform public.move_spare_part(r.part_id,r.quantity,'Receipt for purchase request '||r.id,p_id);
 end if;
 update public.purchase_requests set status=p_status where id=p_id;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'purchase_request_status_changed',p_id);
end;$$;
commit;
