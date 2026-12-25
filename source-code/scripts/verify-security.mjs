// Two-factor and invitation rules on a local PostgreSQL. Never connects to Supabase.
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
for (const file of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));

let count = 0;
async function user(email) {
  const id = `00000000-0000-4000-a000-${String(++count).padStart(12, "0")}`;
  await db.exec("reset role");
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, email]);
  return id;
}
async function as(id, aal = "aal1") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: id, aal })]);
  await db.exec("set role authenticated");
}
const rows = async (sql, args) => (await db.query(sql, args)).rows;
const value = async (sql, args) => Object.values((await rows(sql, args))[0])[0];
const add = (w, email, role) => value("select add_business_member($1,$2,$3)", [w, email, role]);
const join = (w) => value("select request_business_join($1)", [w]);
const roleIn = async (w) => (await rows("select role from my_business_access() where workspace_id=$1", [w]))[0]?.role;

const profile = JSON.parse(readFileSync("src/generated/factory.lumos-led.json", "utf8"));
const boss = await user("boss@example.invalid");
await db.query("update profiles set role='administrator' where id=$1", [boss]);
await as(boss);
const company = (id) => value("select create_business($1::jsonb)", [JSON.stringify({ ...profile, id })]);
const w = await company("security-a");
await db.query("insert into simulation_scenarios(owner_id,name,configuration) values($1,'s','{}')", [boss]);

// Whoever registers first with an invited address gets nothing without the code.
assert.equal(await add(w, "ivan@example.invalid", "administrator"), "pending_registration");
const ivan = await user("ivan@example.invalid");
await as(ivan);
assert.equal(await roleIn(w), undefined);
assert.equal((await rows("select id from business_workspaces")).length, 0);
assert.equal(await join(w), "approved");
assert.equal(await roleIn(w), "administrator");

// The same holds for a profile registered before the invitation.
const maria = await user("maria@example.invalid");
await as(boss);
assert.equal(await add(w, "maria@example.invalid", "editor"), "pending_registration");
await as(maria);
assert.equal(await roleIn(w), undefined);
assert.equal(await join(w), "approved");
assert.equal(await roleIn(w), "editor");

// The code without an invitation is only a request; look-alike emails are refused.
const stranger = await user("stranger@example.invalid");
await as(stranger);
assert.equal(await join(w), "pending");
assert.equal(await roleIn(w), undefined);
const clone = await user("ivаn@example.invalid"); // Cyrillic а
await as(clone);
await assert.rejects(join(w), /Invalid email/);
await as(boss);
await assert.rejects(add(w, "ivаn@example.invalid", "operator"), /Invalid email/);

// Someone who asked first and was invited after that gets the invited role, and the invitation is used up.
const elena = await user("Elena@example.invalid");
await as(elena);
assert.equal(await join(w), "pending");
await as(boss);
assert.equal(await add(w, "elena@example.invalid", "editor"), "pending_registration");
await db.query("select review_business_join_request($1,$2,true)", [w, elena]);
assert.equal((await rows("select email from business_invites where email='elena@example.invalid'")).length, 0);
await as(elena);
assert.equal(await roleIn(w), "editor");
// Without an invitation an approved request is still an operator's.
await as(boss);
await db.query("select review_business_join_request($1,$2,true)", [w, stranger]);
await as(stranger);
assert.equal(await roleIn(w), "operator");
await assert.rejects(db.query("select review_business_join_request($1,$2,true)", [w, stranger]), /administrator required/);

// A password alone (aal1) opens nothing once two-factor sign-in is on.
await db.exec("reset role");
await db.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')", [boss]);
await as(boss);
for (const table of ["business_workspaces", "profiles", "simulation_scenarios", "business_members"])
  assert.equal((await rows(`select * from ${table}`)).length, 0, `${table} open at aal1`);
assert.equal(await roleIn(w), undefined);
await assert.rejects(add(w, "x@example.invalid", "operator"), /administrator required/);
await assert.rejects(join(w), /Verified account required/);
await assert.rejects(db.query("select delete_my_account('boss@example.invalid')"), /code required/);
await as(boss, "aal2");
for (const table of ["business_workspaces", "profiles", "simulation_scenarios", "business_members"])
  assert.notEqual((await rows(`select * from ${table}`)).length, 0, `${table} closed at aal2`);
assert.equal(await roleIn(w), "administrator");

// A member of an approved company is still added to a second one directly.
await db.exec("reset role");
await db.query("insert into business_workspaces(slug,profile,owner_id,approval_status) values('security-b',$1::jsonb,$2,'approved')", [JSON.stringify({ ...profile, id: "security-b" }), boss]);
const second = await value("select id from business_workspaces where slug='security-b'");
await db.query("insert into business_members values($1,$2,'administrator')", [second, boss]);
await as(boss, "aal2");
assert.equal(await add(second, "maria@example.invalid", "operator"), "member_added");
await as(maria);
assert.equal(await roleIn(second), "operator");
console.log("Two-factor and invitation rules hold on local PostgreSQL.");
await db.close();
