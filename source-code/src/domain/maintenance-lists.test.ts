import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { changedBy, maintenanceLists, type MaintenanceList } from "./maintenance";

// Every action of the maintenance page on a local PostgreSQL with the real migrations.
const db = new PGlite();
const boss = "00000000-0000-4000-a000-000000000001";
const lists = Object.keys(maintenanceLists) as MaintenanceList[];
const one = async <T>(sql: string, args: unknown[] = []) =>
  Object.values((await db.query<Record<string, T>>(sql, args)).rows[0])[0];
let company = "",
  asset = "";

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    grant usage on schema public,auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'boss@example.invalid',now())", [boss]);
  company = await one(
    "insert into business_workspaces(slug,profile,owner_id,approval_status) values('c-1',$1::jsonb,$2,'approved') returning id",
    [readFileSync("src/generated/factory.lumos-led.json", "utf8"), boss],
  );
  await db.query("insert into business_members values($1,$2,'administrator') on conflict do nothing", [company, boss]);
  asset = await one("select id from asset_passports where workspace_id=$1 order by machine_id limit 1", [company]);
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: boss })]);
}, 30_000);

const text = (v: unknown) => (v === null ? null : typeof v === "object" ? JSON.stringify(v) : String(v));

it("knows exactly which lists each action changes", async () => {
  const seen: Record<string, Set<MaintenanceList>> = {};
  const content = async () => {
    const all: string[] = [];
    for (const l of lists)
      all.push(await one(`select coalesce(md5(string_agg(to_jsonb(t)::text,'|' order by to_jsonb(t)::text)),'') from ${maintenanceLists[l].table} t`));
    return all;
  };
  /** Runs the action the way the page does and notes which lists are different afterwards. */
  async function act(name: string, args: Record<string, unknown>) {
    const before = await content(),
      keys = Object.keys(args);
    const types = await one<Record<string, string>>(
      `select jsonb_object_agg(a.n,format_type(a.t,null)) from pg_proc p, unnest(p.proargnames[1:p.pronargs],p.proargtypes::oid[]) a(n,t)
       where p.proname=$1 and p.pronamespace='public'::regnamespace`,
      [name],
    );
    const call = keys.map((k, i) => `${k}=>$${i + 1}::text::${types[k]}`).join(",");
    const result = await one<string>(`select ${name}(${call})`, keys.map((k) => text(args[k])));
    const after = await content();
    seen[name] ??= new Set();
    lists.forEach((l, i) => {
      if (before[i] !== after[i]) seen[name].add(l);
    });
    return result;
  }
  const passport = async (p_data: object, p_finance: boolean) =>
    act("save_asset_passport", {
      p_asset: asset,
      p_data,
      p_revision: await one("select revision from asset_passports where id=$1", [asset]),
      p_finance,
    });
  const at = "2026-12-20T10:00:00Z";
  await passport({ hours: 10, nextService: "2020-01-01" }, false);
  await passport({ laborRate: 20, currency: "EUR" }, true);
  await act("record_asset_observation", { p_asset: asset, p_metric: "hours", p_value: 20, p_unit: "h", p_source: "x", p_date: at });
  await act("register_asset_incident", { p_asset: asset, p_data: { description: "x", severity: "low", occurred_at: new Date().toISOString() } });
  const part = await act("save_spare_part", { p_workspace: company, p_id: null, p_data: { name: "P", catalogue: "P-1", minimum: 1 }, p_price: 5, p_currency: "EUR" });
  await act("set_part_price_source", { p_part: part, p_url: "https://example.invalid/x", p_date: "2026-12-20" });
  await act("move_spare_part", { p_part: part, p_quantity: 10, p_reason: "x", p_request: crypto.randomUUID() });
  const purchase = await act("request_spare_purchase", { p_part: part, p_quantity: 3, p_date: null, p_note: "" });
  for (const p_status of ["approved", "received"]) await act("update_spare_purchase", { p_id: purchase, p_status });
  const job = { asset_id: asset, type: "preventive", title: "x", priority: "low", status: "planned", recurrence_days: 30 };
  const cancelled = await act("save_work_order", { p_workspace: company, p_id: null, p_data: job });
  await act("reserve_job_part", { p_job: cancelled, p_part: part, p_quantity: 1 });
  await act("save_work_order", { p_workspace: company, p_id: cancelled, p_data: { ...job, status: "cancelled" } });
  const done = await act("save_work_order", { p_workspace: company, p_id: null, p_data: job });
  await act("reserve_job_part", { p_job: done, p_part: part, p_quantity: 2 });
  await act("attach_work_order_file", { p_job: done, p_title: "x", p_mime: "application/pdf", p_content: btoa("%PDF-1.4") });
  await act("refresh_maintenance_alerts", { p_workspace: company });
  await act("mark_maintenance_notification", { p_id: await one("select id from maintenance_notifications limit 1") });
  await act("complete_work_order", { p_job: done, p_used: { [part]: 2 }, p_hours: 1, p_duration: 1, p_cause: "x", p_solution: "x" });
  await act("set_job_costs", { p_job: done, p_data: { currency: "EUR", external: 5 } });
  const knowledge = await act("publish_repair_knowledge", { p_job: done, p_code: "", p_category: "", p_confirmed: false });
  await act("confirm_repair_knowledge", { p_id: knowledge, p_cause: "y", p_solution: "y" });
  await act("vote_repair_knowledge", { p_id: knowledge, p_helpful: true });

  const sorted = (all: Record<string, Iterable<string>>) =>
    Object.fromEntries(Object.entries(all).map(([name, l]) => [name, [...l].sort()]));
  expect(sorted(seen)).toEqual(sorted(changedBy));
}, 30_000);

it("rings for everyone when a breakdown happens, not when an old one is written down", async () => {
  const register = (description: string, hoursAgo: number) =>
    db.query("select register_asset_incident($1,$2::jsonb)", [
      asset,
      JSON.stringify({ description, severity: "critical", occurred_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString() }),
    ]);
  await register("Спря лентата", 1);
  await register("Стара авария", 48);
  const { rows } = await db.query(
    "select n.title, n.priority, n.workspace_id, a.name from maintenance_notifications n join asset_passports a on a.id=n.asset_id where n.category='incident' and n.title not like '%· x'",
  );
  expect(rows).toEqual([
    { title: `Авария: ${(rows[0] as { name: string }).name} · Спря лентата`, priority: "critical", workspace_id: company, name: expect.any(String) },
  ]);
});

it("does not call a finished service overdue, and still reminds of the next one", async () => {
  const titles = async (data: object) => {
    await db.query("delete from maintenance_notifications");
    await db.query("update asset_passports set data=$2::jsonb where id=$1", [asset, JSON.stringify(data)]);
    await db.query("select refresh_maintenance_alerts($1)", [company]);
    const { rows } = await db.query<{ title: string }>("select title from maintenance_notifications where category='service' and asset_id=$1", [asset]);
    return rows.map((r) => r.title.split("профилактика ")[1]);
  };
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  expect(await titles({ nextService: day(-5) })).toEqual([day(-5)]);
  expect(await titles({ nextService: day(-5), lastServiceDate: day(-2) })).toEqual([]);
  expect(await titles({ nextService: day(-5), lastServiceDate: day(-2), serviceDays: 9 })).toEqual([day(7)]);
  expect(await titles({ nextService: day(3), lastServiceDate: day(-2), serviceDays: 9 })).toEqual([day(3)]);
});

it("covers every action the page can send", () => {
  const folder = "src/components/maintenance/";
  const sent = readdirSync(folder).flatMap((file) =>
    [...readFileSync(folder + file, "utf8").matchAll(/\bmutate\(\s*"(\w+)"/g)].map((m) => m[1]),
  );
  expect(sent.length).toBeGreaterThan(15);
  expect([...new Set(sent)].sort()).toEqual(Object.keys(changedBy).sort());
});

it("finds the company of every row in one way only, as the server's join syntax needs", async () => {
  // A second key, in either direction or through a third table, would make the join ambiguous.
  for (const { table, parent } of Object.values(maintenanceLists) as { table: string; parent?: string }[]) {
    const ways = parent
      ? await one("select count(*)::int from pg_constraint where contype='f' and ((conrelid=$1::regclass and confrelid=$2::regclass) or confrelid=$1::regclass)", [table, parent])
      : await one("select count(*)::int from pg_attribute where attrelid=$1::regclass and attname='workspace_id'", [table]);
    expect([table, ways]).toEqual([table, 1]);
  }
});

it("keeps a stopped company as it was when its owner applies again", async () => {
  const owner = "00000000-0000-4000-a000-000000000009",
    as = (sub: string) => db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub })]),
    apply = (profile: object) => one<string>("select create_owned_workspace($1::jsonb)", [JSON.stringify(profile)]),
    application = async () => (await db.query<{ status: string; note: string }>("select status,note from my_workspace_application()")).rows[0],
    id = `firm-${owner.replaceAll("-", "")}`,
    profile = JSON.parse(readFileSync("src/generated/factory.lumos-led.json", "utf8"));
  const working = { ...profile, id, source: { ...profile.source, kind: "user" }, baseline: { ...profile.baseline, factoryId: id } },
    starter = { ...working, name: "Начало", baseline: { ...working.baseline, machines: working.baseline.machines.slice(0, 2) } };
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@example.invalid',now())", [owner]);
  await db.query("insert into platform_owners(user_id) values($1)", [boss]);
  await as(owner);
  const firm = await apply(starter);
  const count = () => one<number>("select count(*)::int from asset_passports where workspace_id=$1 and active", [firm]);

  // Refused before it was ever used: what is sent next replaces it.
  await as(boss);
  await db.query("select review_workspace($1,false,'Кое производство?')", [firm]);
  await as(owner);
  expect(await application()).toEqual({ status: "rejected", note: "Кое производство?" });
  await apply(working);
  expect(await count()).toBe(working.baseline.machines.length);

  // Used and then stopped: the machines, their history and the settings stay.
  await as(boss);
  await db.query("select review_workspace($1,true)", [firm]);
  await db.query("select platform_suspend_workspace($1,'Неплатен период')", [firm]);
  await as(owner);
  expect(await application()).toEqual({ status: "suspended", note: "Неплатен период" });
  await apply(starter);
  expect(await count()).toBe(working.baseline.machines.length);
  expect(await one("select profile->>'name' from business_workspaces where id=$1", [firm])).toBe(working.name);
  expect(await application()).toEqual({ status: "pending", note: null });
  await as(boss);
});
