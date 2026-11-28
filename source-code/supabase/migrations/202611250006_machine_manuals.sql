-- Small private PDF library; no external search API, public bucket or credentials.
begin;
create table public.machine_manuals(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 machine_id text not null check(length(machine_id) between 1 and 100),
 title text not null check(length(title) between 1 and 180),
 manufacturer text not null default '' check(length(manufacturer)<=100),
 model text not null default '' check(length(model)<=100),
 content text not null check(length(content)<=2796204),
 size_bytes integer not null check(size_bytes between 5 and 2097152),
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create index machine_manuals_machine on public.machine_manuals(workspace_id,machine_id);
alter table public.machine_manuals enable row level security;
revoke all on public.machine_manuals from anon,authenticated;
grant select on public.machine_manuals to authenticated;
create policy manuals_member_read on public.machine_manuals for select to authenticated using(private.business_member(workspace_id));
create function public.save_machine_manual(p_workspace uuid,p_machine text,p_title text,p_content text,p_manufacturer text default '',p_model text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare doc_bytes bytea; doc_id uuid; config jsonb;
begin
 if coalesce(private.business_role(p_workspace),'') not in ('administrator','editor') then raise exception 'Business editor required' using errcode='42501';end if;
 select profile into config from public.business_workspaces where id=p_workspace for update;
 if not exists(select 1 from jsonb_array_elements(config#>'{baseline,machines}') m where m->>'id'=p_machine) then raise exception 'Save the machine configuration before uploading a manual';end if;
 if p_content is null or length(p_content)>2796204 or p_content !~ '^[A-Za-z0-9+/]*={0,2}$' then raise exception 'Invalid PDF';end if;
 doc_bytes:=decode(p_content,'base64');
 if octet_length(doc_bytes)>2097152 or substring(doc_bytes from 1 for 5)<>decode('255044462d','hex') then raise exception 'PDF only, up to 2 MB';end if;
 if (select count(*) from public.machine_manuals where workspace_id=p_workspace and machine_id=p_machine)>=4 then raise exception 'Maximum 4 manuals per machine';end if;
 if (select coalesce(sum(size_bytes),0) from public.machine_manuals where workspace_id=p_workspace)+octet_length(doc_bytes)>33554432 then raise exception 'Factory document limit is 32 MB';end if;
 insert into public.machine_manuals(workspace_id,machine_id,title,manufacturer,model,content,size_bytes,created_by) values(p_workspace,p_machine,p_title,p_manufacturer,p_model,p_content,octet_length(doc_bytes),auth.uid()) returning id into doc_id;
 return doc_id;
end;$$;
revoke all on function public.save_machine_manual(uuid,text,text,text,text,text) from public;
grant execute on function public.save_machine_manual(uuid,text,text,text,text,text) to authenticated;
create function public.remove_machine_manual(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.machine_manuals where id=p_id;
 if coalesce(private.business_role(w),'') not in ('administrator','editor') then raise exception 'Business editor required' using errcode='42501';end if;
 delete from public.machine_manuals where id=p_id;
end;$$;
revoke all on function public.remove_machine_manual(uuid) from public;
grant execute on function public.remove_machine_manual(uuid) to authenticated;
commit;
