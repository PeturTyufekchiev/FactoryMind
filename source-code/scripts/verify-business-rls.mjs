// Optional test-only dependency: @electric-sql/pglite. Never connects to Supabase.
const { PGlite } = await import(
  process.env.FM_PGLITE_MODULE ?? "@electric-sql/pglite"
);
import { readFileSync, writeFileSync } from "node:fs";
const root = process.cwd();
const db = new PGlite();
const checks = [];
await db.exec(
  `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;`,
);
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202611240001_factorymind.sql",
    "utf8",
  ),
);
const a = "00000000-0000-4000-a000-000000000001",
  b = "00000000-0000-4000-a000-000000000002",
  op = "00000000-0000-4000-a000-000000000003",
  newUser = "00000000-0000-4000-a000-000000000004";
await db.exec(
  `insert into auth.users(id,email,email_confirmed_at) values('${a}','a@example.invalid',now()),('${b}','b@example.invalid',now()),('${op}','op@example.invalid',now());update public.profiles set role='administrator' where id in ('${a}','${b}');`,
);
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202611250001_business_workspaces.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202611250002_legacy_write_roles.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202611250003_editor_portfolio.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202611250004_business_branding.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(root + "/supabase/migrations/202611250005_deletion.sql", "utf8"),
);
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202611250006_machine_manuals.sql",
    "utf8",
  ),
);
async function as(id) {
  await db.exec(
    `reset role;select set_config('request.jwt.claim.sub','${id}',false);set role authenticated;`,
  );
}
async function ok(name, condition) {
  if (!condition) throw Error(name);
  checks.push({ name, passed: true });
}
async function denied(name, fn) {
  try {
    await fn();
    throw Error("UNEXPECTED SUCCESS: " + name);
  } catch (e) {
    if (e.message.startsWith("UNEXPECTED")) throw e;
    checks.push({ name, passed: true, code: e.code });
  }
}
const p = JSON.parse(
  readFileSync(root + "/src/generated/factory.lumos-led.json", "utf8"),
);
await as(a);
const w1 = (
  await db.query("select public.create_business($1::jsonb) id", [
    JSON.stringify({ ...p, id: "business-a" }),
  ])
).rows[0].id;
await as(b);
const w2 = (
  await db.query("select public.create_business($1::jsonb) id", [
    JSON.stringify({ ...p, id: "business-b" }),
  ])
).rows[0].id;
await ok(
  "admin_b_sees_only_own_workspace",
  (await db.query("select id from business_workspaces")).rows.length === 1,
);
await denied("cross_business_update", () =>
  db.query("select public.save_business($1,$2::jsonb,1)", [
    w1,
    JSON.stringify({ ...p, id: "business-a" }),
  ]),
);
await denied("cross_business_invite", () =>
  db.query("select public.add_business_member($1,$2,$3)", [
    w1,
    "b@example.invalid",
    "administrator",
  ]),
);
await denied("direct_membership_self_assignment", () =>
  db.query("insert into business_members values($1,$2,$3)", [
    w1,
    b,
    "administrator",
  ]),
);
await ok(
  "admin_b_cannot_list_a_members",
  (await db.query("select * from public.list_business_members($1)", [w1])).rows
    .length === 0,
);
await as(a);
await db.query("select public.add_business_member($1,$2,$3)", [
  w1,
  "op@example.invalid",
  "operator",
]);
await as(op);
await ok(
  "operator_reads_assigned_workspace",
  (await db.query("select id from business_workspaces")).rows[0].id === w1,
);
await denied("operator_cannot_create_business", () =>
  db.query("select public.create_business($1::jsonb)", [
    JSON.stringify({ ...p, id: "operator-factory" }),
  ]),
);
await denied("operator_cannot_save_business", () =>
  db.query("select public.save_business($1,$2::jsonb,1)", [
    w1,
    JSON.stringify({ ...p, id: "business-a" }),
  ]),
);
await denied("operator_cannot_self_promote", () =>
  db.query("select public.add_business_member($1,$2,$3)", [
    w1,
    "op@example.invalid",
    "administrator",
  ]),
);
await denied("legacy_global_role_rpc_closed", () =>
  db.query("select public.set_user_role($1,$2)", [op, "administrator"]),
);
await as(a);
await db.query("select public.save_business($1,$2::jsonb,1)", [
  w1,
  JSON.stringify({ ...p, id: "business-a" }),
]);
await denied("stale_revision_rejected", () =>
  db.query("select public.save_business($1,$2::jsonb,1)", [
    w1,
    JSON.stringify({ ...p, id: "business-a" }),
  ]),
);
await db.query("select public.add_business_member($1,$2,$3)", [
  w1,
  "new@example.invalid",
  "administrator",
]);
await db.exec("reset role");
await db.query("insert into auth.users(id,email) values($1,$2)", [
  newUser,
  "new@example.invalid",
]);
await ok(
  "unconfirmed_email_gets_no_membership",
  (await db.query("select * from business_members where user_id=$1", [newUser]))
    .rows.length === 0,
);
await db.query("update auth.users set email_confirmed_at=now() where id=$1", [
  newUser,
]);
await as(newUser);
await ok(
  "verified_invited_email_joins_correct_business",
  (await db.query("select id from business_workspaces")).rows[0].id === w1,
);
await ok(
  "invited_admin_role_applied",
  (await db.query("select role from profiles where id=$1", [newUser])).rows[0]
    .role === "administrator",
);
await as(b);
await ok(
  "profiles_not_globally_visible",
  (await db.query("select id from profiles")).rows.length === 1,
);
await ok(
  "legacy_scenarios_policy_is_owner_only",
  (
    await db.query(
      "select qual from pg_policies where tablename='simulation_scenarios'",
    )
  ).rows.every((r) => !r.qual.includes("is_admin")),
);
// Editor permissions are checked in PostgreSQL, not just hidden buttons.
await db.exec("reset role");
const ed = "00000000-0000-4000-a000-000000000005";
await db.query(
  "insert into auth.users(id,email,email_confirmed_at) values($1,'editor@example.invalid',now())",
  [ed],
);
await as(a);
await db.query("select public.add_business_member($1,$2,$3)", [
  w1,
  "editor@example.invalid",
  "editor",
]);
let record = (
  await db.query(
    "select profile,revision from business_workspaces where id=$1",
    [w1],
  )
).rows[0];
record.profile.baseline.factoryId = record.profile.id;
await db.query("select public.save_business($1,$2::jsonb,$3)", [
  w1,
  JSON.stringify(record.profile),
  record.revision,
]);
await as(ed);
record = (
  await db.query(
    "select profile,revision from business_workspaces where id=$1",
    [w1],
  )
).rows[0];
await ok(
  "editor_reads_own_factory",
  (
    await db.query("select workspace_id,role from my_business_access()")
  ).rows.some((r) => r.workspace_id === w1 && r.role === "editor"),
);
await ok(
  "editor_does_not_read_foreign_factory",
  (await db.query("select id from business_workspaces where id=$1", [w2])).rows
    .length === 0,
);
const edited = { ...record.profile, layout: "u-shaped" };
await db.query("select public.save_business($1,$2::jsonb,$3)", [
  w1,
  JSON.stringify(edited),
  record.revision,
]);
await ok(
  "editor_saves_layout",
  (await db.query("select profile from business_workspaces where id=$1", [w1]))
    .rows[0].profile.layout === "u-shaped",
);
const rev = record.revision + 1;
await denied("editor_cannot_replace_csv", () =>
  db.query("select public.save_business($1,$2::jsonb,$3,'{}'::jsonb)", [
    w1,
    JSON.stringify(edited),
    rev,
  ]),
);
await denied("editor_cannot_reassign_source", () =>
  db.query("select public.save_business($1,$2::jsonb,$3)", [
    w1,
    JSON.stringify({
      ...edited,
      source: { kind: "measured", label: "forged" },
    }),
    rev,
  ]),
);
await denied("editor_cannot_rename_business", () =>
  db.query("select public.save_business($1,$2::jsonb,$3)", [
    w1,
    JSON.stringify({ ...edited, name: "forged" }),
    rev,
  ]),
);
await denied("editor_cannot_add_people", () =>
  db.query("select public.add_business_member($1,$2,$3)", [
    w1,
    "editor@example.invalid",
    "administrator",
  ]),
);
await denied("editor_cannot_create_business", () =>
  db.query("select public.create_business($1::jsonb)", [
    JSON.stringify({ ...p, id: "editor-new" }),
  ]),
);
await ok(
  "editor_cannot_read_team_directory",
  (await db.query("select * from list_business_members($1)", [w1])).rows
    .length === 0,
);
await denied("editor_cannot_change_own_global_role", () =>
  db.query("update profiles set role='administrator' where id=$1", [ed]),
);
await as(b);
await denied("single_company_admin_cannot_create_second_company", () =>
  db.query("select public.create_business($1::jsonb)", [
    JSON.stringify({ ...p, id: "second-b" }),
  ]),
);
await db.exec("reset role");
await db.query(
  "insert into business_portfolio_access values($1,$1,'administrator'),($1,$2,'operator')",
  [a, op],
);
await as(a);
const w3 = (
  await db.query("select public.create_business($1::jsonb) id", [
    JSON.stringify({ ...p, id: "future-owned-business" }),
  ])
).rows[0].id;
await ok(
  "portfolio_admin_reads_new_owned_business",
  (await db.query("select id from business_workspaces where id=$1", [w3])).rows
    .length === 1,
);
await ok(
  "portfolio_admin_does_not_read_unrelated_owner",
  (await db.query("select id from business_workspaces where id=$1", [w2])).rows
    .length === 0,
);
await as(op);
await ok(
  "portfolio_operator_reads_new_owned_business",
  (await db.query("select id from business_workspaces where id=$1", [w3])).rows
    .length === 1,
);
await ok(
  "portfolio_operator_does_not_read_unrelated_owner",
  (await db.query("select id from business_workspaces where id=$1", [w2])).rows
    .length === 0,
);
await denied("portfolio_operator_cannot_save_layout", () =>
  db.query("select public.save_business($1,$2::jsonb,1)", [
    w3,
    JSON.stringify({ ...p, id: "future-owned-business" }),
  ]),
);
await denied("portfolio_cannot_be_self_assigned", () =>
  db.query(
    "insert into business_portfolio_access values($1,$2,'administrator')",
    [b, op],
  ),
);
await as(ed);
await db.query(
  `select set_business_logo($1,'{"kind":"preset","value":"robot"}'::jsonb)`,
  [w1],
);
await ok(
  "editor_updates_shared_logo",
  (
    await db.query("select logo from business_branding where workspace_id=$1", [
      w1,
    ])
  ).rows[0].logo.value === "robot",
);
await as(op);
await ok(
  "operator_reads_shared_logo",
  (
    await db.query("select logo from business_branding where workspace_id=$1", [
      w1,
    ])
  ).rows[0].logo.value === "robot",
);
await denied("operator_cannot_change_logo", () =>
  db.query(
    `select set_business_logo($1,'{"kind":"preset","value":"leaf"}'::jsonb)`,
    [w1],
  ),
);
await denied("operator_cannot_update_logo_directly", () =>
  db.query("update business_branding set logo='{}' where workspace_id=$1", [
    w1,
  ]),
);
await as(b);
await ok(
  "unrelated_company_cannot_read_logo",
  (
    await db.query("select * from business_branding where workspace_id=$1", [
      w1,
    ])
  ).rows.length === 0,
);
await denied("unrelated_admin_cannot_change_logo", () =>
  db.query(
    `select set_business_logo($1,'{"kind":"preset","value":"leaf"}'::jsonb)`,
    [w1],
  ),
);
await as(a);
await db.query(
  `select set_business_logo($1,'{"kind":"preset","value":"bulb"}'::jsonb)`,
  [w1],
);
await ok(
  "admin_updates_shared_logo",
  (
    await db.query("select logo from business_branding where workspace_id=$1", [
      w1,
    ])
  ).rows[0].logo.value === "bulb",
);
await denied("logo_rejects_external_url", () =>
  db.query("select set_business_logo($1,$2::jsonb)", [
    w1,
    JSON.stringify({
      kind: "upload",
      value: "https://example.invalid/logo.png",
    }),
  ]),
);
await denied("logo_rejects_svg", () =>
  db.query("select set_business_logo($1,$2::jsonb)", [
    w1,
    JSON.stringify({
      kind: "upload",
      value: "data:image/svg+xml;base64,PHN2Zz4=",
    }),
  ]),
);
await denied("logo_rejects_unknown_preset", () =>
  db.query("select set_business_logo($1,$2::jsonb)", [
    w1,
    JSON.stringify({ kind: "preset", value: "unknown" }),
  ]),
);
await denied("logo_rejects_oversize", () =>
  db.query("select set_business_logo($1,$2::jsonb)", [
    w1,
    JSON.stringify({
      kind: "upload",
      value: "data:image/png;base64,iVBORw0KGgo" + "A".repeat(200000),
    }),
  ]),
);
await db.exec("reset role");
await ok(
  "logo_audit_recorded",
  (
    await db.query(
      "select id from audit_events where action='business_logo_updated' and entity_id=$1",
      [w1],
    )
  ).rows.length === 2,
);
await as(a);
const legacy = (
  await db.query(
    "insert into factories(name) values('Legacy test') returning id",
  )
).rows[0].id;
await db.exec("reset role");
await db.query("update profiles set role='operator' where id=$1", [a]);
await as(a);
await ok(
  "demoted_owner_keeps_read_access",
  (await db.query("select id from factories where id=$1", [legacy])).rows
    .length === 1,
);
await ok(
  "demoted_owner_cannot_delete_legacy_factory",
  (await db.query("delete from factories where id=$1 returning id", [legacy]))
    .rows.length === 0,
);
await db.exec("reset role;set role anon");
await denied("anonymous_business_access_denied", () =>
  db.query("select * from business_workspaces"),
);
await as(ed);
const manualContent = Buffer.from("%PDF-1.4\nTest fixture only").toString(
  "base64",
);
const machineId = record.profile.baseline.machines[0].id;
const manualId = (
  await db.query("select save_machine_manual($1,$2,$3,$4,$5,$6) id", [
    w1,
    machineId,
    "test.pdf",
    manualContent,
    "Maker",
    "M1",
  ])
).rows[0].id;
await ok(
  "editor_uploads_manual",
  (await db.query("select id from machine_manuals where id=$1", [manualId]))
    .rows.length === 1,
);
await as(op);
await ok(
  "operator_reads_manual",
  (
    await db.query("select content from machine_manuals where id=$1", [
      manualId,
    ])
  ).rows[0].content === manualContent,
);
await denied("operator_cannot_upload_manual", () =>
  db.query("select save_machine_manual($1,$2,$3,$4)", [
    w1,
    machineId,
    "test.pdf",
    manualContent,
  ]),
);
await denied("operator_cannot_remove_manual", () =>
  db.query("select remove_machine_manual($1)", [manualId]),
);
await as(b);
await ok(
  "foreign_admin_cannot_read_manual",
  (await db.query("select id from machine_manuals where id=$1", [manualId]))
    .rows.length === 0,
);
await denied("foreign_admin_cannot_remove_manual", () =>
  db.query("select remove_machine_manual($1)", [manualId]),
);
await as(ed);
await denied("manual_requires_saved_machine", () =>
  db.query("select save_machine_manual($1,$2,$3,$4)", [
    w1,
    "unknown-machine",
    "test.pdf",
    manualContent,
  ]),
);
await denied("manual_rejects_non_pdf", () =>
  db.query("select save_machine_manual($1,$2,$3,$4)", [
    w1,
    machineId,
    "bad.pdf",
    Buffer.from("not PDF").toString("base64"),
  ]),
);
await db.query("select remove_machine_manual($1)", [manualId]);
await ok(
  "editor_removes_manual",
  (await db.query("select id from machine_manuals where id=$1", [manualId]))
    .rows.length === 0,
);
await db.exec("reset role");
await db.exec(
  readFileSync(
    root + "/supabase/migrations/202612180001_member_photo.sql",
    "utf8",
  ),
);
const photo = "data:image/jpeg;base64,/9j/4AAQ";
await as(op);
await db.query("update profiles set photo=$1 where id=$2", [photo, op]);
await db.query("update profiles set photo=$1 where id=$2", [photo, a]);
for (const bad of [
  "https://example.invalid/a.jpg",
  "data:image/svg+xml;base64,PHN2Zz4=",
  photo + "A".repeat(200000),
])
  await denied("photo_rejects_" + bad.slice(0, 15), () =>
    db.query("update profiles set photo=$1 where id=$2", [bad, op]),
  );
await denied("photo_grant_does_not_open_role", () =>
  db.query("update profiles set role='administrator' where id=$1", [op]),
);
const teamPhotos = async () =>
  (await db.query("select * from list_business_member_photos($1)", [w1])).rows;
await ok("operator_cannot_list_photos", (await teamPhotos()).length === 0);
await as(b);
await ok("foreign_admin_cannot_list_photos", (await teamPhotos()).length === 0);
await as(a);
const seen = await teamPhotos();
await ok(
  "admin_sees_only_the_photo_the_member_set",
  seen.length === 1 && seen[0].user_id === op && seen[0].photo === photo,
);
await as(ed);
await denied("editor_cannot_delete_company", () =>
  db.query("select delete_business($1,$2)", [w1, "business-a"]),
);
await as(b);
await denied("delete_requires_exact_confirmation", () =>
  db.query("select delete_business($1,$2)", [w2, "wrong"]),
);
await db.query("select delete_business($1,$2)", [w2, "business-b"]);
await ok(
  "company_deleted",
  (await db.query("select id from business_workspaces where id=$1", [w2])).rows
    .length === 0,
);
await as(ed);
await denied("account_delete_wrong_confirmation", () =>
  db.query("select delete_my_account($1)", ["wrong"]),
);
await db.exec("reset role");
const edMail = (
  await db.query("select email from auth.users where id=$1", [ed])
).rows[0].email;
await as(ed);
await db.query("select delete_my_account($1)", [edMail]);
await db.exec("reset role");
await ok(
  "account_deleted",
  (await db.query("select id from auth.users where id=$1", [ed])).rows
    .length === 0,
);
await ok(
  "other_company_survives_account_delete",
  (await db.query("select id from business_workspaces where id=$1", [w1])).rows
    .length === 1,
);
writeFileSync(
  root + "/reports/business-rls-local.json",
  JSON.stringify(
    {
      date: "2026-11-25",
      engine: "PGlite PostgreSQL WASM (local)",
      liveSupabase: false,
      passed: checks.length,
      checks,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `${checks.length} business isolation checks passed on local PostgreSQL.`,
);
await db.close();
const setup = new PGlite();
await setup.exec(
  `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;`,
);
for (const f of [
  "202611240001_factorymind.sql",
  "202611250001_business_workspaces.sql",
  "202611250002_legacy_write_roles.sql",
  "202611250003_editor_portfolio.sql",
])
  await setup.exec(readFileSync(root + "/supabase/migrations/" + f, "utf8"));
const accounts = [
  ["factory-admin", null],
  ["factory-operator", null],
  ...["HeavyClay", "LumosAuto", "VedrePack"].flatMap((name, i) =>
    ["Admin", "Operator", "Editor"].map((role) => [
      name + role,
      ["heavy-clay", "lumos-led", "verde-pack"][i],
    ]),
  ),
];
const accountIds = [];
for (let i = 0; i < accounts.length; i++) {
  const id = `00000000-0000-4000-b000-${String(i + 1).padStart(12, "0")}`;
  accountIds.push(id);
  await setup.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
    [id, `pepietrash+${accounts[i][0]}@gmail.com`],
  );
}
for (const slug of ["heavy-clay", "lumos-led", "verde-pack"])
  await setup.query(
    "insert into business_workspaces(slug,profile,owner_id) values($1,$2::jsonb,$3)",
    [slug, JSON.stringify({ ...p, id: slug }), accountIds[0]],
  );
await setup.exec(
  readFileSync(root + "/supabase/setup/demo_accounts.sql", "utf8"),
);
let verified = 0;
for (let i = 0; i < accounts.length; i++) {
  await setup.exec(
    `reset role;select set_config('request.jwt.claim.sub','${accountIds[i]}',false);set role authenticated;`,
  );
  const access = (
    await setup.query(
      "select w.slug,a.role from my_business_access() a join business_workspaces w on w.id=a.workspace_id",
    )
  ).rows;
  if (
    access.length !== (i < 2 ? 3 : 1) ||
    (i >= 2 && access[0].slug !== accounts[i][1])
  )
    throw Error("Incorrect account scope: " + accounts[i][0]);
  const profile = (
    await setup.query("select display_name,role from profiles where id=$1", [
      accountIds[i],
    ])
  ).rows[0];
  if (
    !profile.display_name ||
    profile.role !==
      (accounts[i][0].toLowerCase().endsWith("admin")
        ? "administrator"
        : accounts[i][0].toLowerCase().endsWith("editor")
          ? "editor"
          : "operator")
  )
    throw Error("Incorrect display name/role");
  verified++;
}
writeFileSync(
  root + "/reports/demo-assignments-local.json",
  JSON.stringify(
    {
      date: "2026-11-25",
      engine: "PGlite PostgreSQL WASM (local)",
      liveSupabase: false,
      accountsVerified: verified,
      overviewAccounts: 2,
      singleFactoryAccounts: 9,
      passwordsUsed: false,
    },
    null,
    2,
  ) + "\n",
);
console.log(`${verified} exact demo account assignments verified locally.`);
await setup.close();
