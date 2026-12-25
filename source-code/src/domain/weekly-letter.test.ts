import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
// The built copy the server function sends with.
// @ts-expect-error plain JavaScript without types
import { weeklyLetter as built } from "../../supabase/functions/weekly-letter/letter.js";
import { emptyStop, shiftsCsv, stopsCsv, type ManualShift } from "./manual-entry";
import { letterWeek, weeklyLetter } from "./weekly-letter";

const shift = (date: string, letter: "A" | "B", total = 4500): ManualShift => ({
  id: date + letter, name: "", date, shift: letter, plannedMinutes: 480, speed: 10, total, good: total - 45,
  unplannedStopMinutes: 20, plannedStopMinutes: null, slowMinutes: null,
});
const days = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `2026-12-${String(from + i).padStart(2, "0")}`);
const week = { from: "2026-12-14", to: "2026-12-20" };
const base = { workspace_id: "w-1", company: 'Стъкло <b>"АД"', week, appUrl: "https://app.example.invalid" };
const oee = shiftsCsv(
  [...days(7, 11), ...days(14, 18), "2026-12-21"]
    .flatMap((d) => [shift(d, "A", d > "2026-12-20" ? 100 : 4500), shift(d, "B")])
    .filter((s) => s.id !== "2026-12-16B"),
);

describe("weekly letter", () => {
  it("covers the last whole week, Monday to Sunday", () => {
    for (const now of ["2026-12-21T05:00Z", "2026-12-23T12:00Z", "2026-12-27T23:59Z"])
      expect(letterWeek(new Date(now))).toEqual(week);
  });

  it("says the loss, its cause and the missing shift, and escapes names", () => {
    const stops = stopsCsv([{ ...emptyStop("LED"), machine: "Преса", date: "2026-12-15", startTime: "10:00", endTime: "10:20", cause: "<i>Сензор" }]);
    const letter = weeklyLetter({ ...base, oee, stops })!;
    // 45 of 4500 scrapped, 4500 of the 4600 possible, 20 of 480 minutes stood still.
    expect(letter.subject).toBe('Стъкло <b>"АД": ефективност 92,8% за 14.12 – 20.12');
    expect(letter.html).toContain("Най-много губите от: престой");
    expect(letter.html).toContain("Стъкло &lt;b&gt;&quot;АД&quot;");
    expect(letter.html).toContain("&lt;i&gt;Сензор, 20 мин.");
    expect(letter.html).toContain(">16.12 Смяна B<");
    expect(letter.html).toContain(">9<"); // shifts of this week only
    for (const page of ["overview", "settings"])
      expect(letter.html).toContain(`href="https://app.example.invalid/#${page}?workspace=w-1"`);
    expect(built({ ...base, oee, stops }), "rebuild letter.js, see weekly-letter.ts").toEqual(letter);
  });

  it("asks once about an empty week, then leaves an unused company alone", () => {
    const before = shiftsCsv(days(7, 11).map((d) => shift(d, "A")));
    expect(weeklyLetter({ ...base, oee: before })!.subject).toContain("няма въведени смени");
    expect(weeklyLetter({ ...base, oee: shiftsCsv([shift("2026-12-04", "A")]) })).toBeNull();
  });
});

it("the database names only administrators who want the letter, to the server only", async () => {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
    create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status text);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    grant usage on schema public,auth to authenticated, service_role;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  const id = (n: number) => `00000000-0000-4000-a000-00000000000${n}`;
  const profile = JSON.parse(readFileSync("src/generated/factory.lumos-led.json", "utf8"));
  for (const n of [1, 2, 3, 4])
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)", [id(n), `p${n}@example.invalid`, n === 4 ? null : new Date()]);
  for (const [slug, status, text] of [["firm-a", "approved", oee], ["firm-b", "pending", oee], ["firm-c", "approved", ""]]) {
    const { rows } = await db.query<{ id: string }>("insert into business_workspaces(slug,profile,owner_id,approval_status,csv_files) values($1,$2::jsonb,$3,$4,jsonb_build_object('beforeOee',jsonb_build_object('text',$5::text))) returning id", [slug, JSON.stringify({ ...profile, id: slug }), id(1), status, text]);
    for (const [n, role] of [[1, "administrator"], [2, "operator"], [3, "administrator"], [4, "administrator"]] as const)
      await db.query("insert into business_members(workspace_id,user_id,role) values($1,$2,$3) on conflict do nothing", [rows[0].id, id(n), role]);
  }
  const ask = async () => (await db.query<{ email: string; workspace_id: string; user_id: string }>("select * from weekly_letter_recipients('2026-12-14')")).rows;
  await db.exec("set role service_role");
  const [first, ...rest] = await ask();
  expect([first, ...rest].map((r) => r.email)).toEqual(["p1@example.invalid", "p3@example.invalid"]);
  await db.query("insert into weekly_letters(workspace_id,user_id,week) values($1,$2,'2026-12-14')", [first.workspace_id, first.user_id]);
  expect((await ask()).map((r) => r.email)).toEqual(["p3@example.invalid"]);
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: id(3) })]);
  await db.exec("set role authenticated");
  await expect(ask()).rejects.toThrow(/permission denied/);
  await expect(db.query("select * from weekly_letters")).rejects.toThrow(/permission denied/);
  await db.query("update profiles set weekly_email=false where id=$1", [id(3)]);
  await db.exec("reset role");
  expect(await ask()).toEqual([]);
}, 30_000);
