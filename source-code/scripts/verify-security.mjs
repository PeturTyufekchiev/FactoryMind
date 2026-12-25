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
// Someone taken out of the company: no access, no way back by an old approval or invitation, no open task left in their name.
const remove = (w, id) => db.query("select remove_business_member($1,$2)", [w, id]);
await as(maria);
await assert.rejects(remove(w, elena), /administrator required/);
await as(boss, "aal2");
await assert.rejects(remove(w, boss), /yourself or the workspace owner/);
await as(ivan);
await assert.rejects(remove(w, boss), /yourself or the workspace owner/);
await as(boss, "aal2");
const machine = await value("select id from asset_passports where workspace_id=$1 limit 1", [w]);
const task = (title) => value("select save_work_order($1,$2)", [w, JSON.stringify({ asset_id: machine, title, type: "preventive", priority: "medium", status: "planned", assignee_id: elena })]);
const [open, done] = [await task("open"), await task("done")];
await db.exec("reset role");
await db.query("update work_orders set status='completed' where id=$1", [done]);
await as(boss, "aal2");
await remove(w, elena);
assert.deepEqual((await rows("select assignee_id from work_orders where id=any($1) order by title desc", [[open, done]])).map((r) => r.assignee_id), [null, elena]);
await assert.rejects(remove(w, elena), /Direct member not found/);
await as(elena);
assert.equal(await roleIn(w), undefined);
assert.equal((await rows("select id from business_workspaces")).length, 0);
assert.equal((await rows("select * from my_role_notices()")).length, 0);
assert.equal(await join(w), "pending");

// "No" takes the invitation back with it, and an invitation can be withdrawn before it is used.
await as(boss, "aal2");
assert.equal(await add(w, "elena@example.invalid", "editor"), "pending_registration");
await db.query("select review_business_join_request($1,$2,false)", [w, elena]);
await as(elena);
assert.equal(await join(w), "declined");
await as(boss, "aal2");
const late = await user("late@example.invalid");
await as(boss, "aal2");
assert.equal(await add(w, "late@example.invalid", "administrator"), "pending_registration");
await as(maria);
await assert.rejects(db.query("select cancel_business_invite($1,'late@example.invalid')", [w]), /administrator required/);
await as(boss, "aal2");
await db.query("select cancel_business_invite($1,' Late@example.invalid')", [w]);
await assert.rejects(db.query("select cancel_business_invite($1,'late@example.invalid')", [w]), /Invitation not found/);
await as(late);
assert.equal(await join(w), "pending");
assert.equal(await roleIn(w), undefined);

// The editor who proposed hears the answer once; nobody else does.
const answers = () => rows("select id,kind,approved from my_proposal_answers()");
const propose = async (seconds) => {
  await as(maria);
  const { profile: now, revision } = (await rows("select profile,revision from business_workspaces where id=$1", [w]))[0];
  await db.query("select submit_company_baseline($1,$2,$3,'')", [w, JSON.stringify({ ...now.baseline, durationMinutes: seconds }), revision]);
  return value("select id from company_baseline_proposals where status='pending'");
};
const first = await propose(41);
assert.equal((await answers()).length, 0);
await as(ivan);
assert.equal((await rows("select id from company_baseline_proposals")).length, 0);
await db.query("select review_company_baseline($1,$2,true)", [w, first]);
const refused = await propose(42);
await as(ivan);
await db.query("select review_company_baseline($1,$2,false)", [w, refused]);
assert.equal((await answers()).length, 0);
await db.query("select acknowledge_proposal_answer($1)", [first]);
await as(maria);
assert.deepEqual(await answers(), [{ id: first, kind: "baseline", approved: true }, { id: refused, kind: "baseline", approved: false }]);
await db.query("select acknowledge_proposal_answer($1)", [first]);
assert.deepEqual((await answers()).map((a) => a.id), [refused]);
await as(boss, "aal2");
await remove(w, maria);
await as(maria);
assert.equal((await answers()).length, 0);
// An administrator who is out reads nothing of the company, even if the old profile-wide role still says administrator.
await db.exec("reset role");
await db.query("update profiles set role='administrator' where id=$1", [ivan]);
await as(boss, "aal2");
await remove(w, ivan);
await as(ivan);
assert.equal(await roleIn(w), undefined);
for (const table of ["business_workspaces", "business_members", "business_invites", "asset_passports", "work_orders", "company_baseline_proposals", "factory_profile_proposals"])
  assert.equal((await rows(`select * from ${table}`)).length, 0, `${table} open to a removed administrator`);
await assert.rejects(add(w, "x@example.invalid", "operator"), /administrator required/);
await db.exec("reset role; set role anon");
for (const call of ["remove_business_member(null,null)", "cancel_business_invite(null,null)", "my_proposal_answers()", "acknowledge_proposal_answer(null)"])
  await assert.rejects(db.query(`select ${call}`), /permission denied/);
console.log("Two-factor and invitation rules hold on local PostgreSQL.");
await db.close();
