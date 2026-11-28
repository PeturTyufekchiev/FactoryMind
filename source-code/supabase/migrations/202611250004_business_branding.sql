-- One shared logo per factory; no per-user authorization or password changes.
begin;
create function private.business_logo_valid(value jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(value)='object' and value-array['kind','value']='{}'::jsonb and jsonb_typeof(value->'value')='string' and (
  (value->>'kind'='preset' and value->>'value' in ('robot','bulb','brick','box','leaf','gear')) or
  (value->>'kind'='upload' and length(value->>'value')<=200000 and value->>'value' ~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$')
 ),false);
$$;
revoke all on function private.business_logo_valid(jsonb) from public;
create table public.business_branding(
 workspace_id uuid primary key references public.business_workspaces(id),
 logo jsonb not null check(private.business_logo_valid(logo)),
 updated_by uuid not null references public.profiles(id),
 updated_at timestamptz not null default now()
);
alter table public.business_branding enable row level security;
revoke all on public.business_branding from anon,authenticated;
grant select on public.business_branding to authenticated;
create policy branding_member_read on public.business_branding for select to authenticated using(private.business_member(workspace_id));
create function public.set_business_logo(p_workspace uuid,p_logo jsonb) returns void language plpgsql security definer set search_path='' as $$
 begin
 if coalesce(private.business_role(p_workspace),'') not in ('administrator','editor') then raise exception 'Business editor required' using errcode='42501'; end if;
 if not private.business_logo_valid(p_logo) then raise exception 'Invalid business logo' using errcode='22023'; end if;
 insert into public.business_branding(workspace_id,logo,updated_by) values(p_workspace,p_logo,auth.uid()) on conflict(workspace_id) do update set logo=excluded.logo,updated_by=excluded.updated_by,updated_at=now();
 insert into public.audit_events(actor_id,action,entity_id) values(auth.uid(),'business_logo_updated',p_workspace);
 end;
$$;
revoke all on function public.set_business_logo(uuid,jsonb) from public;
grant execute on function public.set_business_logo(uuid,jsonb) to authenticated;
commit;
