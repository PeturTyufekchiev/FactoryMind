// Access rules and speed with many companies, on a local PostgreSQL. Never connects to Supabase.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const { PGlite } = await import(
  process.env.FM_PGLITE_MODULE ?? "@electric-sql/pglite"
);
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
  create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, status text);
  create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
  create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
  grant usage on schema public,auth to authenticated;`);
const rows = async (sql, args) => (await db.query(sql, args)).rows;
const files = readdirSync("supabase/migrations").sort();
const first = files.findIndex((f) => f.startsWith("202612230003")), last = files.findIndex((f) => f.startsWith("202612230004"));
const migrate = async (list) => { await db.exec("reset role"); for (const f of list) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8")); };
await migrate(files.slice(0, first));
async function as(id, aal = "aal1") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: id, aal })]);
  await db.exec("set role authenticated");
}
const person = (n) => `00000000-0000-4000-a000-${String(n).padStart(12, "0")}`;
await db.query("insert into auth.users(id,email,email_confirmed_at) select ('00000000-0000-4000-a000-'||lpad(g::text,12,'0'))::uuid,'u'||g||'@example.invalid',now() from generate_series(1,30) g");
const profile = readFileSync("src/generated/factory.lumos-led.json", "utf8");
const grow = async (n, owners = 7) => {
  await db.exec("reset role; alter table business_workspaces disable trigger user");
  await db.query("insert into business_workspaces(slug,profile,owner_id,approval_status) select 'c-'||g,$1::jsonb,('00000000-0000-4000-a000-'||lpad((1+g%$3::int)::text,12,'0'))::uuid,(array['approved','approved','approved','pending','rejected'])[1+g%5] from generate_series((select count(*)+1 from business_workspaces),$2::int) g", [profile, n, owners]);
  await db.exec("alter table business_workspaces enable trigger user; analyze");
};

// Members, portfolio viewers, both at once and nobody.
await grow(60);
await db.exec(`
  insert into business_members select b.id,p.id,(array['operator','editor','administrator'])[1+abs(hashtext(b.id::text||p.id::text))%3]
    from business_workspaces b cross join profiles p where abs(hashtext(p.id::text||b.slug))%6=0 and p.id<>'${person(30)}';
  insert into business_portfolio_access select o.id,v.id,(array['operator','administrator'])[1+abs(hashtext(v.id::text||o.id::text))%2]
    from profiles o cross join profiles v where o.id<='${person(7)}' and o.id<>v.id and abs(hashtext(o.id::text||v.id::text))%5=0 and v.id<>'${person(30)}';
  insert into auth.mfa_factors(user_id,status) values('${person(8)}','verified'),('${person(9)}','unverified');`);
// A little of everything in every company, so each reading rule has rows to show and to hide.
await db.exec(`
  insert into asset_passports(workspace_id,machine_id,name) select id,'m-1','M' from business_workspaces;
  insert into asset_finance(asset_id) select id from asset_passports;
  insert into asset_observations(asset_id,measured_at,metric,value,unit,source) select id,now(),'hours',1,'h','x' from asset_passports;
  insert into asset_incidents(workspace_id,asset_id,occurred_at,description,severity) select workspace_id,id,now(),'x','low' from asset_passports;
  insert into work_orders(workspace_id,asset_id,incident_id,type,title,priority) select workspace_id,asset_id,id,'repair','x','low' from asset_incidents;
  insert into maintenance_costs(job_id) select id from work_orders;
  insert into spare_parts(workspace_id,name,catalogue) select id,'P','P-1' from business_workspaces;
  insert into part_prices(part_id,unit_price) select id,1 from spare_parts;
  insert into part_reservations select j.id,p.id,1 from work_orders j join spare_parts p using(workspace_id);
  insert into stock_movements(request_id,part_id,job_id,quantity,reason) select gen_random_uuid(),part_id,job_id,1,'x' from part_reservations;
  insert into purchase_requests(workspace_id,part_id,quantity) select workspace_id,id,1 from spare_parts;
  insert into maintenance_knowledge(workspace_id,job_id,manufacturer,model,symptoms,cause,solution) select workspace_id,id,'x','x','x','x','x' from work_orders;
  insert into knowledge_votes select k.id,p.id,true from maintenance_knowledge k cross join profiles p where abs(hashtext(k.id::text||p.id::text))%9=0;
  insert into maintenance_notifications(workspace_id,asset_id,job_id,category,title,priority,dedup_key) select workspace_id,asset_id,id,'x','x','low',id::text from work_orders;
  insert into notification_reads select n.id,p.id from maintenance_notifications n cross join profiles p where abs(hashtext(n.id::text||p.id::text))%9=0;
  insert into factory_profile_proposals(workspace_id,author_id,original,proposed) select b.id,p.id,'{}','{}' from business_workspaces b cross join profiles p where abs(hashtext(b.id::text||p.id::text))%9=0;
  insert into simulation_scenarios(owner_id,name,configuration,shared,workspace_id) select p.id,'x','{}',s,b.id from business_workspaces b cross join profiles p cross join (values(true),(false)) v(s) where abs(hashtext(p.id::text||b.id::text))%9=0;
  insert into simulation_results(scenario_id,result,engine_version) select id,'{}','x' from simulation_scenarios;
  insert into datasets(name,kind,checksum,imported_by) select 'x','oee',md5(p.id::text)||md5(p.id::text),p.id from profiles p;
  insert into production_shifts select gen_random_uuid(),id,2,now(),0,0,0,0,0,0,0,0,0,0,0,0 from datasets;
  insert into downtime_events select gen_random_uuid(),id,2,now(),'x','x','x','Unplanned','x','',now(),now(),0 from datasets;
  analyze;`);
// What everyone reads and may change, with the older wording of the rules and with the faster one.
const tables = (await rows("select distinct tablename t from pg_policies where schemaname='public' order by 1")).map((x) => x.t);
const changes = ["delete from simulation_scenarios where true", "delete from simulation_results where true", "update profiles set display_name='x' where true",
  "update simulation_scenarios set name='y' where workspace_id is null", "insert into simulation_results(scenario_id,result) select id,'{}' from simulation_scenarios where owner_id=auth.uid()"];
async function answers() {
  const found = {};
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 30])
    for (const aal of ["aal1", "aal2"]) {
      await as(person(n), aal);
      const mine = (found[`${n} ${aal}`] = { access: (await rows("select workspace_id||' '||role r from my_business_access() order by 1")).map((x) => x.r) });
      for (const t of tables) mine[t] = await rows(`select to_jsonb(x)::text r from public.${t} x order by 1`).then((l) => l.map((x) => x.r), (e) => e.message);
      for (const sql of changes) {
        await db.exec("begin");
        mine[sql] = await db.query(sql).then((r) => r.affectedRows, (e) => e.message);
        await db.exec("rollback");
      }
    }
  return found;
}
const rules = "select tablename t,concat_ws(' ',tablename,policyname,qual,with_check) as id from pg_policies where schemaname='public'";
await db.exec("reset role");
const oldRules = await rows(rules);
const older = await answers();
await migrate(files.slice(first, last + 1));
const newer = await answers();
for (const who in older) for (const what in older[who]) assert.deepEqual(newer[who][what], older[who][what], `person ${who}: ${what}`);
const count = (what) => Object.values(older).reduce((sum, x) => sum + x[what].length, 0);
const rewritten = (await rows(rules)).filter((r) => !oldRules.some((o) => o.id === r.id));
assert(rewritten.length > 20);
assert.deepEqual(rewritten.filter((r) => !count(r.t)), [], "every rewritten rule needs trial rows");
// From before the companies existed; the app does not read them.
const unused = ["audit_events", "factories", "financial_parameters", "machines", "production_lines"];
assert.equal(older["8 aal1"].access.length, 0, "a password alone must open nothing");
assert(older["8 aal2"].access.length > 0);
assert.equal(older["30 aal2"].access.length, 0);
await migrate(files.slice(last + 1));

// The number on the bell is the one the browser used to count from both lists.
const all = await rows("select id from business_workspaces order by 1");
let unread = 0;
for (const n of [1, 2, 3, 8, 12, 30]) {
  await as(person(n), "aal2");
  const notices = await rows("select id,workspace_id w from maintenance_notifications"), marks = (await rows("select notification_id id from notification_reads")).map((r) => r.id);
  const bell = await rows("select b.id,unread_maintenance_notices(b.id) n from unnest($1::uuid[]) b(id) order by 1", [all.map((x) => x.id)]);
  assert.deepEqual(bell, all.map(({ id }) => ({ id, n: notices.filter((x) => x.w === id && !marks.includes(x.id)).length })), `bell of person ${n}`);
  unread += bell.reduce((sum, x) => sum + x.n, 0);
}
assert(unread > 20 && unread < 6 * all.length);
await db.exec("reset role; set role anon");
await assert.rejects(rows("select unread_maintenance_notices($1)", [all[0].id]), /permission denied/);
await db.exec("reset role");

// A new rule or foreign key must be fast too, or be left out here on purpose.
assert.deepEqual(await rows("select tablename t from pg_policies where schemaname='public' and replace(coalesce(qual,'')||coalesce(with_check,''),'( SELECT auth.uid() AS uid)','') ~ 'auth\\.uid\\(\\)' and tablename<>all($1) order by 1", [unused]), [{ t: "business_portfolio_access" }]);
const slowKeys = await rows(`select c.conrelid::regclass::text||'.'||a.attname as key from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
  where c.contype='f' and c.connamespace='public'::regnamespace and c.conrelid::regclass::text<>all($1) and a.attname !~ '^(created|confirmed|reviewed|changed|updated|invited)_by$|^author_id$'
  and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1] and i.indpred is null) order by 1`, [unused]);
assert.deepEqual(slowKeys.map((x) => x.key), ["business_join_requests.user_id", "company_baseline_proposals.workspace_id", "company_notices.workspace_id", "knowledge_votes.user_id",
  "role_change_notices.workspace_id", "simulation_scenarios.workspace_id", "weekly_letters.user_id", "work_orders.assignee_id"]);

// One person with one company must not wait longer because others joined.
const single = "00000000-0000-4000-a000-000000000099";
await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'single@example.invalid',now())", [single]);
await db.query("insert into business_members select id,$1,'editor' from business_workspaces where slug='c-1'", [single]);
const time = async (sql) => {
  const t = [];
  for (let i = 0; i < 15; i++) { const s = performance.now(); assert.equal((await rows(sql)).length, 1); t.push(performance.now() - s); }
  return t.sort((a, b) => a - b)[7];
};
// As in life, almost every company has an owner of its own.
await db.query("insert into auth.users(id,email,email_confirmed_at) select ('00000000-0000-4000-a000-'||lpad(g::text,12,'0'))::uuid,'u'||g||'@example.invalid',now() from generate_series(31,10000) g where g<>99");
const speed = {};
for (const n of [60, 10000]) {
  await grow(n, 10000);
  await as(single);
  speed[n] = [await time("select * from my_business_access()"), await time("select id,revision from business_workspaces")];
}
for (const i of [0, 1])
  assert(speed[10000][i] < speed[60][i] * 3 + 1, `slower with more companies: ${speed[60][i]} → ${speed[10000][i]} ms`);
console.log(`${count("access")} access answers and the rows behind ${rewritten.length} rewritten rules match; 60 → 10000 companies: ${speed[60].map((t, i) => `${t.toFixed(2)} → ${speed[10000][i].toFixed(2)} ms`).join(", ")}.`);
await db.close();
