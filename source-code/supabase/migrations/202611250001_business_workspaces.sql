-- FactoryMind: isolated businesses. Apply AFTER 202611240001.
-- No passwords or auth.users inserts. Pending memberships join only on verified email.
begin;
create table public.business_workspaces (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check(slug ~ '^[a-z][a-z0-9-]{1,60}$'),
 profile jsonb not null check(jsonb_typeof(profile)='object'),
 csv_files jsonb not null default '{}' check(jsonb_typeof(csv_files)='object' and octet_length(csv_files::text)<=16000000),
 owner_id uuid not null references public.profiles(id),
 revision integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.business_members (
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 role text not null check(role in ('administrator','operator')),
 primary key(workspace_id,user_id)
);
create index business_members_user on public.business_members(user_id,workspace_id);
create table public.business_invites (
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 email text not null check(email=lower(trim(email)) and position('@' in email)>1),
 role text not null check(role in ('administrator','operator')),
 invited_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), primary key(workspace_id,email)
);
create function private.business_member(w uuid,admin_only boolean default false) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.business_members where workspace_id=w and user_id=auth.uid() and (not admin_only or role='administrator'));
$$;
revoke all on function private.business_member(uuid,boolean) from public;
grant execute on function private.business_member(uuid,boolean) to authenticated;
create function private.business_profile_valid(p jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(p)='object' and p->>'schemaVersion'='1' and p->>'id' ~ '^[a-z][a-z0-9-]{1,60}$' and length(p->>'name') between 1 and 200 and jsonb_typeof(p#>'{baseline,machines}')='array' and jsonb_array_length(p#>'{baseline,machines}') between 2 and 20,false);
$$;
revoke all on function private.business_profile_valid(jsonb) from public;
alter table public.business_workspaces enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invites enable row level security;
revoke all on public.business_workspaces,public.business_members,public.business_invites from anon,authenticated;
grant select on public.business_workspaces,public.business_members,public.business_invites to authenticated;
create policy business_read on public.business_workspaces for select to authenticated using(private.business_member(id));
create policy members_read on public.business_members for select to authenticated using(private.business_member(workspace_id));
create policy invites_read on public.business_invites for select to authenticated using(private.business_member(workspace_id,true));
create function public.create_business(p_profile jsonb,p_csv_files jsonb default '{}') returns uuid
 language plpgsql security definer set search_path='' as $$
 declare w uuid;
 begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 if not private.business_profile_valid(p_profile) then raise exception 'Invalid factory profile'; end if;
 insert into public.business_workspaces(slug,profile,csv_files,owner_id) values(p_profile->>'id',p_profile,p_csv_files,auth.uid()) returning id into w;
 insert into public.business_members values(w,auth.uid(),'administrator');
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'business_created',w);
 return w;
 end;
$$;
create function public.save_business(p_workspace uuid,p_profile jsonb,p_revision integer,p_csv_files jsonb default null) returns integer
 language plpgsql security definer set search_path='' as $$
 declare rev integer;
 begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 if not private.business_profile_valid(p_profile) then raise exception 'Invalid factory profile'; end if;
 update public.business_workspaces set profile=p_profile,csv_files=coalesce(p_csv_files,csv_files),revision=revision+1,updated_at=now()
 where id=p_workspace and slug=p_profile->>'id' and revision=p_revision returning revision into rev;
 if rev is null then raise exception 'Configuration changed; reload before saving' using errcode='40001'; end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'business_updated',p_workspace);
 return rev;
 end;
$$;
create function public.add_business_member(p_workspace uuid,p_email text,p_role text) returns text
 language plpgsql security definer set search_path='' as $$
 declare target uuid; address text:=lower(trim(p_email));
 begin
 if not private.business_member(p_workspace,true) then raise exception 'Business administrator required' using errcode='42501'; end if;
 if p_role not in ('administrator','operator') or length(address)>254 or address !~ '^[^ @]+@[^ @]+\.[^ @]+$' then raise exception 'Invalid email or role'; end if;
 select id into target from auth.users where lower(email)=address and email_confirmed_at is not null;
 -- Membership assignment is append-only: this operation cannot demote an existing administrator.
 if target is not null then
 insert into public.business_members values(p_workspace,target,p_role) on conflict do nothing;
 if p_role='administrator' then update public.profiles set role='administrator' where id=target; end if;
 else
 insert into public.business_invites(workspace_id,email,role,invited_by) values(p_workspace,address,p_role,auth.uid()) on conflict(workspace_id,email) do update set role=excluded.role,invited_by=excluded.invited_by;
 end if;
 insert into public.audit_events(actor_id,action,entity_id,details) values(auth.uid(),'business_member_added',p_workspace,jsonb_build_object('role',p_role,'pending',target is null));
 return case when target is null then 'pending_registration' else 'member_added' end;
 end;
$$;
create function public.list_business_members(p_workspace uuid) returns table(user_id uuid,display_name text,role text)
 language sql stable security definer set search_path='' as $$
 select m.user_id,p.display_name,m.role from public.business_members m join public.profiles p on p.id=m.user_id where m.workspace_id=p_workspace and private.business_member(p_workspace,true);
$$;
create function private.join_pending_businesses() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if new.email_confirmed_at is null then return new; end if;
 insert into public.business_members(workspace_id,user_id,role) select workspace_id,new.id,role from public.business_invites where email=lower(new.email) on conflict do nothing;
 if exists(select 1 from public.business_members where user_id=new.id and role='administrator') then update public.profiles set role='administrator' where id=new.id; end if;
 delete from public.business_invites where email=lower(new.email);
 return new;
 end;
$$;
revoke all on function private.join_pending_businesses() from public;
create trigger factorymind_workspace_join after insert or update of email_confirmed_at on auth.users for each row execute function private.join_pending_businesses();
revoke all on function public.create_business(jsonb,jsonb),public.save_business(uuid,jsonb,integer,jsonb),public.add_business_member(uuid,text,text),public.list_business_members(uuid) from public;
grant execute on function public.create_business(jsonb,jsonb),public.save_business(uuid,jsonb,integer,jsonb),public.add_business_member(uuid,text,text),public.list_business_members(uuid) to authenticated;

-- Close the original single-business/global-admin access paths before admitting other firms.
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid());
revoke execute on function public.set_user_role(uuid,text) from authenticated;
alter table public.factories add column owner_id uuid references public.profiles(id) default auth.uid();
alter table public.financial_parameters add column owner_id uuid references public.profiles(id) default auth.uid();
drop policy read_authenticated on public.factories;
drop policy manage_admin on public.factories;
create policy factory_owner on public.factories for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid() and private.is_admin());
drop policy read_authenticated on public.production_lines;
drop policy manage_admin on public.production_lines;
create policy line_owner on public.production_lines for all to authenticated using(exists(select 1 from public.factories f where f.id=factory_id and f.owner_id=auth.uid())) with check(exists(select 1 from public.factories f where f.id=factory_id and f.owner_id=auth.uid()) and private.is_admin());
drop policy read_authenticated on public.machines;
drop policy manage_admin on public.machines;
create policy machine_owner on public.machines for all to authenticated using(exists(select 1 from public.production_lines l join public.factories f on f.id=l.factory_id where l.id=line_id and f.owner_id=auth.uid())) with check(exists(select 1 from public.production_lines l join public.factories f on f.id=l.factory_id where l.id=line_id and f.owner_id=auth.uid()) and private.is_admin());
drop policy historical_read on public.datasets;
create policy imported_owner on public.datasets for select to authenticated using(imported_by=auth.uid());
drop policy historical_read on public.production_shifts;
create policy shift_owner on public.production_shifts for select to authenticated using(exists(select 1 from public.datasets d where d.id=dataset_id and d.imported_by=auth.uid()));
drop policy historical_read on public.downtime_events;
create policy downtime_owner on public.downtime_events for select to authenticated using(exists(select 1 from public.datasets d where d.id=dataset_id and d.imported_by=auth.uid()));
drop policy scenario_owner on public.simulation_scenarios;
create policy scenario_owner on public.simulation_scenarios for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy result_owner on public.simulation_results;
create policy result_owner on public.simulation_results for all to authenticated using(exists(select 1 from public.simulation_scenarios s where s.id=scenario_id and s.owner_id=auth.uid())) with check(exists(select 1 from public.simulation_scenarios s where s.id=scenario_id and s.owner_id=auth.uid()));
drop policy finance_admin on public.financial_parameters;
create policy finance_owner on public.financial_parameters for all to authenticated using(owner_id=auth.uid() and private.is_admin()) with check(owner_id=auth.uid() and private.is_admin());
drop policy audit_admin on public.audit_events;
create policy audit_owner on public.audit_events for select to authenticated using(actor_id=auth.uid() and private.is_admin());
commit;
