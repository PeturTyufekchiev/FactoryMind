import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { lastTypedShift, withoutRow, withoutStopOf, savedShifts, shiftsCsv, stopReasons, stopsCsv, emptyStop, type ManualShift } from "./manual-entry";
import { parseDowntime, parseOee, wholeShift } from "./data";
import { diagnostics } from "./analytics";
import { replayEvents } from "./replay";
import { parseBusinessFiles, type BusinessFiles } from "./onboarding";

// public.add_shift on a local PostgreSQL, against the calculation the app uses.
const db = new PGlite();
const profile = JSON.parse(readFileSync("src/generated/factory.lumos-led.json", "utf8"));
const day = new Date().toISOString().slice(0, 10);
const [y, m, d] = day.split("-").map(Number);
const ids = { boss: 1, ivan: 2, maria: 3, stranger: 4 };
type Who = keyof typeof ids;
const id = (who: Who) => `00000000-0000-4000-a000-00000000000${ids[who]}`;
let company = "", example = "", pending = "";

async function as(who: Who | null) {
  await db.exec("reset role");
  if (!who) return;
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: id(who) })]);
  await db.exec("set role authenticated");
}
const one = async <T>(sql: string, args: unknown[] = []) =>
  Object.values((await db.query<Record<string, T>>(sql, args)).rows[0])[0];
interface Added { added: boolean; revision: number; files: BusinessFiles }
async function add(w: string, v: Partial<ManualShift> & { again?: boolean; reason?: string; machine?: string } = {}) {
  const r = await one<Added>("select add_shift($1,$2::date,$3,$4::numeric,$5::numeric,$6,$7,$8::numeric,$10,$11,$9)", [
    w, v.date ?? day, v.shift ?? "A", v.plannedMinutes ?? 480, v.speed ?? 12.5,
    v.total ?? 5000, (v.total ?? 5000) - (v.good ?? 4900), v.unplannedStopMinutes ?? 30, v.again ?? false, v.reason ?? "", v.machine ?? "",
  ]);
  return { ...r, file: r.files.beforeOee! };
}
async function store(w: string, text: string) {
  await as(null);
  await db.query("update business_workspaces set csv_files=jsonb_build_object('beforeOee',jsonb_build_object('name','x.csv','text',$2::text)) where id=$1", [w, text]);
}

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
  for (const who of Object.keys(ids) as Who[])
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id(who), `${who}@example.invalid`]);
  await db.query("update profiles set display_name='Иван \"Ваньо\", Петров' where id=$1", [id("ivan")]);
  await db.query("update profiles set display_name='' where id=$1", [id("maria")]);
  const create = (slug: string, status: string) =>
    one<string>("insert into business_workspaces(slug,profile,owner_id,approval_status) values($1,$2::jsonb,$3,$4) returning id",
      [slug, JSON.stringify({ ...profile, id: slug }), id("boss"), status]);
  company = await create("firm-a", "approved");
  example = await create("example-a", "approved");
  pending = await create("firm-b", "pending");
  for (const w of [company, example, pending])
    for (const who of ["ivan", "maria"] as const)
      await db.query("insert into business_members(workspace_id,user_id,role) values($1,$2,'operator') on conflict do nothing", [w, id(who)]);
}, 60_000);

it("writes the same row the app would write", async () => {
  await as("ivan");
  const cases: Partial<ManualShift>[] = [
    {},
    { shift: "B", plannedMinutes: 455.5, speed: 3.333, total: 1234, good: 1200, unplannedStopMinutes: 7.25 },
    { shift: "C", total: 0, good: 0, unplannedStopMinutes: 480 },
  ];
  for (const c of cases) {
    const shift = { id: "", name: "", date: day, shift: "A", plannedMinutes: 480, speed: 12.5, total: 5000, good: 4900, unplannedStopMinutes: 30, plannedStopMinutes: null, slowMinutes: null, ...c } as ManualShift;
    const { file } = await add(company, c);
    const expected = parseOee(shiftsCsv([shift])).data[0];
    const { data, report } = parseOee(file.text);
    expect(report.issues.filter((i) => i.severity === "error")).toEqual([]);
    for (const [key, value] of Object.entries(expected))
      if (key !== "sourceRow" && typeof value === "number")
        expect(data.at(-1)![key as "oee"], key).toBeCloseTo(value, 5);
    expect(data.at(-1)!.date).toBe(day);
  }
});

it("names who entered the shift and keeps the next letter", async () => {
  await as("ivan");
  const text = await one<string>("select csv_files#>>'{beforeOee,text}' from business_workspaces where id=$1", [company]);
  expect(savedShifts(text).at(-1)!.name).toBe("Смяна A · Иван Ваньо Петров");
  expect(lastTypedShift(text)).toMatchObject({ shift: "C", date: day });
  await as("maria");
  const { file } = await add(company, { shift: "" , again: true });
  expect(savedShifts(file.text)[0].name).toBe("Смяна · Оператор");
});

it("does not count a repeated send, and asks before a second record", async () => {
  await as("ivan");
  const again = await add(company);
  expect(again.added).toBe(false);
  await expect(add(company, { total: 5100 })).rejects.toThrow(/already entered/);
  expect((await add(company, { total: 5100, again: true })).added).toBe(true);
});

it("keeps the shifts of an uploaded file and adds the name column", async () => {
  const uploaded = readFileSync("public/data/lumos-led/LumosAuto_OEE_SYNTHETIC_before.csv", "utf8");
  await store(company, uploaded);
  await as("ivan");
  const { file } = await add(company);
  const old = parseOee(uploaded).data, now = parseOee(file.text).data;
  expect(now).toHaveLength(old.length + 1);
  expect(now.slice(0, -1).map((r) => [r.date, r.oee, r.totalQuantity])).toEqual(old.map((r) => [r.date, r.oee, r.totalQuantity]));
  expect(savedShifts(file.text)[0].name).toBe("Смяна A · Иван Ваньо Петров");
});

it("still knows the saved shifts after an administrator took one out", async () => {
  await store(company, shiftsCsv([{ id: "", name: "", date: "2026-01-05", shift: "A", plannedMinutes: 480, speed: 12.5, total: 1, good: 1, unplannedStopMinutes: 0, plannedStopMinutes: null, slowMinutes: null }]));
  await as("ivan");
  const takeOut = async (text: string, total: number) => {
    const left = withoutRow(text, savedShifts(text).find((r) => r.total === total)!.sourceRow);
    await store(company, left);
    await as("ivan");
    return left;
  };
  await add(company);
  let { file } = await add(company, { shift: "B", total: 4000, good: 4000 });
  await takeOut(file.text, 1);
  expect((await add(company)).added).toBe(false);
  ({ file } = await add(company, { shift: "C", total: 3000, good: 3000 }));
  const left = await takeOut(file.text, 4000);
  expect(savedShifts(left).map((r) => r.total)).toEqual([3000, 5000]);
  expect((await add(company, { shift: "C", total: 3000, good: 3000 })).added).toBe(false);
  await expect(add(company, { total: 5100 })).rejects.toThrow(/already entered/);
  // The one that was taken out can be entered again.
  expect((await add(company, { shift: "B", total: 4000, good: 4000 })).added).toBe(true);
});

it("keeps why and where the line stood, without inventing the hour", async () => {
  const machine = profile.baseline.machines[1].name;
  await store(company, shiftsCsv([{ id: "", name: "", date: "2026-01-05", shift: "A", plannedMinutes: 480, speed: 12.5, total: 1, good: 1, unplannedStopMinutes: 0, plannedStopMinutes: null, slowMinutes: null }]));
  await as("ivan");
  expect((await add(company)).files.beforeDowntime).toBeUndefined();
  let last!: Added;
  for (const [i, [reason, name]] of stopReasons.entries()) {
    last = await add(company, { shift: "B", total: 100 + i, good: 100 + i, again: true, reason, machine: i ? "" : machine });
    expect(parseDowntime(last.files.beforeDowntime!.text).data.at(-1)).toMatchObject({ date: day, group: reason, cause: name, minutes: 30, location: i ? "-" : machine, note: "Смяна B · Иван Ваньо Петров" });
  }
  const files = parseBusinessFiles(last.files), stops = files.before.stops.data;
  expect(files.before.stops.report.issues).toEqual([]);
  expect(stops.every(wholeShift)).toBe(true);
  expect(replayEvents(stops)).toEqual([]);
  // Minutes count; a shift's total is not one breakdown with that length.
  expect(diagnostics(stops)).toMatchObject({ unplanned: 180, events: 0, failures: 0, meanMinutes: null });
  // Taking a shift out takes its reason too, and only its own.
  const shift = savedShifts(last.files.beforeOee!.text).find((r) => r.total === 100)!;
  expect(parseDowntime(withoutStopOf(last.files.beforeDowntime!.text, shift)!).data).toHaveLength(5);
  expect(withoutStopOf(last.files.beforeDowntime!.text, { ...shift, name: "Смяна C" })).toBe(last.files.beforeDowntime!.text);
  for (const bad of [{ reason: "OTHER" }, { reason: "FAILURE", machine: "Няма такава" }])
    await expect(add(company, { shift: "C", ...bad })).rejects.toThrow(/Invalid shift/);
});

it("adds the reason to stops that were typed one by one", async () => {
  const typed = stopsCsv([{ ...emptyStop("Крушки, 10W"), machine: 'Преса "2"', date: day, startTime: "10:00", endTime: "10:20", cause: "Сензор" }]);
  await as(null);
  await db.query("update business_workspaces set csv_files=csv_files||jsonb_build_object('beforeDowntime',jsonb_build_object('name','x.csv','text',$2::text)) where id=$1", [company, typed]);
  await as("ivan");
  const { files } = await add(company, { shift: "C", total: 77, good: 77, reason: "MATERIAL" });
  const { data, report } = parseDowntime(files.beforeDowntime!.text);
  expect(data.map((r) => [r.location, r.cause, r.minutes])).toEqual([['Преса "2"', "Сензор", 20], ["-", "Липса на материал", 30]]);
  expect(report.rejected).toBe(0);
  expect(files.beforeDowntime!.name).toBe("x.csv");
});

it("refuses outsiders, pending companies, bad numbers and the example set", async () => {
  await as("stranger");
  await expect(add(company)).rejects.toThrow(/member required/);
  await as("ivan");
  await expect(add(pending)).rejects.toThrow(/member required/);
  await expect(add(example)).rejects.toThrow(/first shift/);
  for (const bad of [{ total: -1, good: -1 }, { good: 6000 }, { unplannedStopMinutes: 481 }, { plannedMinutes: 0 }, { speed: 0 }, { speed: Number.NaN }, { shift: "D" as "A" }, { date: `${y + 1}-${String(m).padStart(2, "0")}-${String(Math.min(d, 28)).padStart(2, "0")}` }])
    await expect(add(company, { again: true, ...bad }), JSON.stringify(bad)).rejects.toThrow(/Invalid shift/);
  await expect(db.query("update business_workspaces set csv_files='{}' where id=$1", [company]).then((r) => { if (!r.affectedRows) throw Error("no rows"); })).rejects.toThrow();
});
