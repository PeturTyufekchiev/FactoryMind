-- Explicit user-initiated permanent deletion. No deletion occurs when applying this migration.
begin;
alter table public.business_branding alter column updated_by drop not null;
alter table public.business_branding drop constraint business_branding_updated_by_fkey;
alter table public.business_branding add constraint business_branding_updated_by_fkey foreign key(updated_by) references public.profiles(id) on delete set null;
create function private.purge_business(w uuid) returns void language plpgsql security definer set search_path='' as $$
declare slug_value text;
begin
 select slug into slug_value from public.business_workspaces where id=w;
 delete from public.simulation_scenarios where configuration->>'factoryId'=slug_value;
 delete from public.audit_events where entity_id=w;
 delete from public.business_branding where workspace_id=w;
 delete from public.business_workspaces where id=w;
end;$$;
revoke all on function private.purge_business(uuid) from public;
create function public.delete_business(p_workspace uuid,p_confirmation text) returns void language plpgsql security definer set search_path='' as $$
declare expected text;
begin
 if not private.business_member(p_workspace,true) then raise exception 'Administrator required' using errcode='42501';end if;
 select slug into expected from public.business_workspaces where id=p_workspace for update;
 if expected is null or p_confirmation is distinct from expected then raise exception 'Confirmation mismatch';end if;
 perform private.purge_business(p_workspace);
end;$$;
revoke all on function public.delete_business(uuid,text) from public;
grant execute on function public.delete_business(uuid,text) to authenticated;
create function public.delete_my_account(p_confirmation text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); email_value text; w uuid;
begin
 select email into email_value from auth.users where id=u;
 if u is null or p_confirmation is distinct from email_value then raise exception 'Confirmation mismatch' using errcode='42501';end if;
 for w in select id from public.business_workspaces where owner_id=u loop perform private.purge_business(w);end loop;
 update public.business_branding set updated_by=null where updated_by=u;
 delete from public.business_invites where invited_by=u or email=lower(email_value);
 delete from public.business_portfolio_access where owner_id=u or viewer_id=u;
 delete from public.simulation_scenarios where owner_id=u;
 delete from public.production_shifts where dataset_id in (select id from public.datasets where imported_by=u);
 delete from public.downtime_events where dataset_id in (select id from public.datasets where imported_by=u);
 delete from public.datasets where imported_by=u;
 delete from public.financial_parameters where factory_id in (select id from public.factories where owner_id=u);
 delete from public.machines where line_id in (select l.id from public.production_lines l join public.factories f on f.id=l.factory_id where f.owner_id=u);
 delete from public.production_lines where factory_id in (select id from public.factories where owner_id=u);
 delete from public.factories where owner_id=u;
 delete from public.audit_events where actor_id=u;
 delete from auth.users where id=u;
end;$$;
revoke all on function public.delete_my_account(text) from public;
grant execute on function public.delete_my_account(text) to authenticated;
commit;
