import json,pathlib
root=pathlib.Path(__file__).resolve().parent.parent
sources=json.loads((root/'research/machines/download-report.json').read_text())
refs=[{k:s[k] for k in ['factory','machine','manufacturer','model','url','facts']} for s in sources if s['machine']]
# JSON is embedded as a dollar-quoted SQL literal, not shell-interpolated.
text="""-- Explicitly requested demo setup; no permissions, passwords, historical CSV or accounts change.
-- Existing initialLayout and nonempty technical passport fields are preserved.
begin;
do $setup$
declare w public.business_workspaces; v_profile jsonb; machine jsonb; machines jsonb; reference jsonb; asset public.asset_passports; additions jsonb; source_id text; layout_name text; seed_value integer;
 refs jsonb:= $references$"""+json.dumps(refs,ensure_ascii=False)+"""$references$::jsonb;
begin
 for w in select * from public.business_workspaces where slug in ('heavy-clay','lumos-led','verde-pack') for update loop
  source_id:=w.slug;
  layout_name:=case source_id when 'heavy-clay' then 'linear' when 'lumos-led' then 'u-shaped' else 'vertical' end;
  seed_value:=case source_id when 'heavy-clay' then 42 when 'lumos-led' then 137 else 829 end;
  machines:='[]';
  for machine in select value from jsonb_array_elements(w.profile#>'{baseline,machines}') loop
   select value into reference from jsonb_array_elements(refs) where value->>'factory'=source_id and value->>'machine'=machine->>'id';
   if reference is not null and coalesce(machine->>'manufacturer','')='' and coalesce(machine->>'model','')='' then
    machine:=machine||jsonb_build_object('manufacturer',reference->>'manufacturer','model',reference->>'model','equipmentMode','generic');
   end if;
   machines:=machines||jsonb_build_array(machine);
  end loop;
  v_profile:=w.profile||jsonb_build_object('layout',layout_name,'initialLayout',coalesce(w.profile->'initialLayout',jsonb_build_object('layout',coalesce(w.profile->>'layout','linear'),'lineName',w.profile->'lineName','product',w.profile->'product','productVisual',w.profile->'productVisual','machines',w.profile#>'{baseline,machines}')));
  v_profile:=jsonb_set(v_profile,'{baseline,machines}',machines);v_profile:=jsonb_set(v_profile,'{baseline,seed}',to_jsonb(seed_value));
  update public.business_workspaces set profile=v_profile,revision=revision+1,updated_at=now() where id=w.id;
  for asset in select * from public.asset_passports where workspace_id=w.id and active loop
   select value into reference from jsonb_array_elements(refs) where value->>'factory'=source_id and value->>'machine'=asset.machine_id;
   additions:='{}';
   if coalesce(asset.data->>'serial','')='' then additions:=additions||jsonb_build_object('serial','DEMO-'||upper(replace(source_id,'-',''))||'-'||left(asset.id::text,8));end if;
   if coalesce(asset.data->>'condition','')='' then additions:=additions||jsonb_build_object('condition','DEMO — учебен паспорт на моделна линия, не доказателство за реален фирмен актив.');end if;
   if coalesce(asset.data->>'specifications','')='' then additions:=additions||jsonb_build_object('specifications',case when reference is not null then reference->>'facts' else 'DEMO generic station. Manufacturer, service intervals and real specifications require user documentation.' end);end if;
   if coalesce(asset.data->>'measurementNotes','')='' then additions:=additions||jsonb_build_object('measurementNotes',case when reference is not null then reference->>'url' else 'DEMO assumptions; no manufacturer service limits provided.' end);end if;
   update public.asset_passports set data=data||additions,revision=revision+1 where id=asset.id;
  end loop;
  insert into public.audit_events(action,entity_id,details) values('demo_configuration_research',w.id,jsonb_build_object('layout',layout_name,'seed',seed_value,'historicalDataChanged',false,'demonstration',true));
 end loop;
end $setup$;
commit;
select slug,profile->>'layout' as layout,profile#>>'{baseline,seed}' as seed,(select count(*) from public.asset_passports a where a.workspace_id=w.id and a.data->>'serial' like 'DEMO-%') as demo_passports from public.business_workspaces w where slug in ('heavy-clay','lumos-led','verde-pack') order by slug;
"""
(root/'supabase/admin/apply_researched_demo_profiles.sql').write_text(text)
