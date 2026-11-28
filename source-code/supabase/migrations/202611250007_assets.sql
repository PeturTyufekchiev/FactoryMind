-- Stage 1. Persistent machine identity, public technical data and separate private finance.
begin;
create table public.asset_passports(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.business_workspaces(id) on delete cascade,
 machine_id text not null,
 name text not null,manufacturer text not null default '',model text not null default '',
 active boolean not null default true,
 data jsonb not null default '{}' check(jsonb_typeof(data)='object' and octet_length(data::text)<=250000),
 revision integer not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(workspace_id,machine_id)
);
create index asset_passports_workspace on public.asset_passports(workspace_id,active);
create table public.asset_finance(
 asset_id uuid primary key references public.asset_passports(id) on delete cascade,
 data jsonb not null default '{}' check(jsonb_typeof(data)='object'),updated_at timestamptz not null default now()
);
alter table public.asset_passports enable row level security;
alter table public.asset_finance enable row level security;
revoke all on public.asset_passports,public.asset_finance from anon,authenticated;
grant select on public.asset_passports,public.asset_finance to authenticated;
create policy asset_read on public.asset_passports for select to authenticated using(private.business_member(workspace_id));
create policy asset_finance_read on public.asset_finance for select to authenticated using(exists(select 1 from public.asset_passports a where a.id=asset_id and private.business_member(a.workspace_id,true)));
create function private.am_editor(w uuid) returns boolean language sql stable security definer set search_path='' as $$select coalesce(private.business_role(w) in ('administrator','editor'),false)$$;
revoke all on function private.am_editor(uuid) from public;
create function private.sync_asset_passports() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.asset_passports(workspace_id,machine_id,name,manufacturer,model)
 select new.id,m->>'id',m->>'name',coalesce(m->>'manufacturer',''),coalesce(m->>'model','') from jsonb_array_elements(new.profile#>'{baseline,machines}') m
 on conflict(workspace_id,machine_id) do update set name=excluded.name,manufacturer=excluded.manufacturer,model=excluded.model,active=true,updated_at=now();
 update public.asset_passports a set active=false,updated_at=now() where a.workspace_id=new.id and not exists(select 1 from jsonb_array_elements(new.profile#>'{baseline,machines}') m where m->>'id'=a.machine_id);
 return new;
end;$$;
revoke all on function private.sync_asset_passports() from public;
create trigger sync_asset_passports after insert or update of profile on public.business_workspaces for each row execute function private.sync_asset_passports();
insert into public.asset_passports(workspace_id,machine_id,name,manufacturer,model)
 select b.id,m->>'id',m->>'name',coalesce(m->>'manufacturer',''),coalesce(m->>'model','') from public.business_workspaces b cross join lateral jsonb_array_elements(b.profile#>'{baseline,machines}') m;
create function public.save_asset_passport(p_asset uuid,p_data jsonb,p_revision integer,p_finance boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare w uuid; key text; value jsonb; n numeric;
begin
 select workspace_id into w from public.asset_passports where id=p_asset for update;
 if not coalesce(private.am_editor(w),false) or (p_finance and not private.business_member(w,true)) then raise exception 'Insufficient asset permission' using errcode='42501';end if;
 if jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>250000 then raise exception 'Invalid asset data';end if;
 for key,value in select * from jsonb_each(p_data) loop
  if p_finance then
   if key not in ('purchasePrice','residualValue','currency','laborRate','unitMargin','electricityPrice','replacementPrice','installationCost','annualRepair','replacementAnnualRepair','annualEnergyKwh','replacementAnnualEnergyKwh','annualOutput','replacementAnnualOutput','remainingLife','replacementLife','saleValue','discountRate','quoteUrl','quoteDate') then raise exception 'Unknown finance field';end if;
  elsif key not in ('serial','year','purchaseDate','commissionDate','warrantyEnd','warrantyTerms','supplier','serviceContact','specifications','capacity','powerKw','energyKwh','hours','condition','photo','nextService','serviceHours','lastServiceDate','lastServiceHours','serviceDays','warningDays','warrantyWarningDays','temperatureLimit','vibrationLimit','measurementNotes') then raise exception 'Unknown technical field';end if;
  if key in ('purchasePrice','residualValue','laborRate','unitMargin','electricityPrice','replacementPrice','installationCost','annualRepair','replacementAnnualRepair','annualEnergyKwh','replacementAnnualEnergyKwh','annualOutput','replacementAnnualOutput','remainingLife','replacementLife','saleValue','discountRate','capacity','powerKw','energyKwh','hours','serviceHours','lastServiceHours','serviceDays','temperatureLimit','vibrationLimit','year') and value<>'null'::jsonb then
   if jsonb_typeof(value)<>'number' then raise exception 'Numeric field required';end if;n:=(value#>>'{}')::numeric;
   if n<0 or n>1000000000000 then raise exception 'Invalid nonnegative value';end if;
   if key='discountRate' and n>1 then raise exception 'Discount rate must be between 0 and 1';end if;
  end if;
  if key in ('purchaseDate','commissionDate','warrantyEnd','nextService','lastServiceDate','quoteDate') and value<>'null'::jsonb then perform (value#>>'{}')::date;end if;
  if key='photo' and value<>'null'::jsonb and (value#>>'{}') !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$' then raise exception 'PNG photo required';end if;
  if key in ('warningDays','warrantyWarningDays') and (jsonb_typeof(value)<>'array' or jsonb_array_length(value)>12 or exists(select 1 from jsonb_array_elements_text(value) d where d!~ '^[0-9]{1,4}$')) then raise exception 'Invalid warning intervals';end if;
 end loop;
 if p_finance then
  insert into public.asset_finance(asset_id,data) values(p_asset,p_data) on conflict(asset_id) do update set data=excluded.data,updated_at=now();
 else
  update public.asset_passports set data=p_data,revision=revision+1,updated_at=now() where id=p_asset and revision=p_revision;
  if not found then raise exception 'Asset changed; reload' using errcode='40001';end if;
 end if;
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),case when p_finance then 'asset_finance_saved' else 'asset_passport_saved' end,p_asset);
end;$$;
revoke all on function public.save_asset_passport(uuid,jsonb,integer,boolean) from public;
grant execute on function public.save_asset_passport(uuid,jsonb,integer,boolean) to authenticated;
-- Existing PDF records remain valid and private. Add bounded searchable text by page.
alter table public.machine_manuals add column category text not null default 'operating';
alter table public.machine_manuals add column version text not null default '';
alter table public.machine_manuals add column document_date date;
alter table public.machine_manuals add column pages jsonb not null default '[]' check(jsonb_typeof(pages)='array' and octet_length(pages::text)<=1500000);
create function public.describe_machine_manual(p_id uuid,p_category text,p_version text,p_date date,p_pages jsonb) returns void language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 select workspace_id into w from public.machine_manuals where id=p_id;
 if not coalesce(private.am_editor(w),false) then raise exception 'Editor required' using errcode='42501';end if;
 if p_category not in ('operating','service','electrical','specification','parts','warranty','safety','report') or length(p_version)>100 or jsonb_typeof(p_pages)<>'array' or jsonb_array_length(p_pages)>300 or octet_length(p_pages::text)>1500000 then raise exception 'Invalid document metadata';end if;
 update public.machine_manuals set category=p_category,version=p_version,document_date=p_date,pages=p_pages where id=p_id;
end;$$;
revoke all on function public.describe_machine_manual(uuid,text,text,date,jsonb) from public;
grant execute on function public.describe_machine_manual(uuid,text,text,date,jsonb) to authenticated;
commit;
