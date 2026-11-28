const { PGlite } = await import(
  process.env.FM_PGLITE_MODULE ?? "@electric-sql/pglite"
);
import { readFileSync, writeFileSync } from "node:fs";
const db = new PGlite();
const checks = [];
await db.exec(
  `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated;`,
);
for (const name of [
  "202611240001_factorymind.sql",
  "202611250001_business_workspaces.sql",
  "202611250002_legacy_write_roles.sql",
  "202611250003_editor_portfolio.sql",
  "202611250004_business_branding.sql",
  "202611250005_deletion.sql",
  "202611250006_machine_manuals.sql",
  "202611250007_assets.sql",
  "202611250008_maintenance.sql",
  "202611250009_maintenance_alerts.sql",
  "202611250010_maintenance_details.sql",
  "202611250011_maintenance_validation.sql",
])
  await db.exec(readFileSync("supabase/migrations/" + name, "utf8"));
const ids = [
  "00000000-0000-4000-a000-000000000001",
  "00000000-0000-4000-a000-000000000002",
  "00000000-0000-4000-a000-000000000003",
  "00000000-0000-4000-a000-000000000004",
];
const [a, b, op, ed] = ids;
for (let i = 0; i < ids.length; i++)
  await db.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
    [ids[i], ["a", "b", "op", "ed"][i] + "@example.invalid"],
  );
await db.exec(
  "update profiles set role='administrator' where id in ('" +
    a +
    "','" +
    b +
    "');",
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
  readFileSync("src/generated/factory.lumos-led.json", "utf8"),
);
await as(a);
const w = (
  await db.query("select create_business($1::jsonb) id", [
    JSON.stringify({ ...p, id: "asset-test" }),
  ])
).rows[0].id;
await db.query("select add_business_member($1,$2,$3)", [
  w,
  "ed@example.invalid",
  "editor",
]);
await db.query("select add_business_member($1,$2,$3)", [
  w,
  "op@example.invalid",
  "operator",
]);
const assets = (
  await db.query("select * from asset_passports order by machine_id")
).rows;
const asset = assets[0];
await ok(
  "layout_automatically_creates_passports",
  assets.length === p.baseline.machines.length,
);
await db.query("select save_asset_passport($1,$2::jsonb,1,false)", [
  asset.id,
  JSON.stringify({
    hours: 100,
    nextService: "2020-01-01",
    warrantyEnd: "2020-02-01",
    warningDays: [30, 14, 7, 1],
  }),
]);
await db.query("select save_asset_passport($1,$2::jsonb,1,true)", [
  asset.id,
  JSON.stringify({ laborRate: 20, currency: "EUR", purchasePrice: 1000 }),
]);
await as(op);
await ok(
  "operator_reads_passports",
  (await db.query("select id from asset_passports")).rows.length ===
    assets.length,
);
await ok(
  "operator_cannot_read_finance",
  (await db.query("select * from asset_finance")).rows.length === 0,
);
await denied("operator_cannot_edit_passport", () =>
  db.query("select save_asset_passport($1,'{}',2,false)", [asset.id]),
);
const incident = (
  await db.query("select register_asset_incident($1,$2::jsonb) id", [
    asset.id,
    JSON.stringify({
      occurred_at: "2026-11-25T08:00:00Z",
      description: "Observed fault",
      severity: "high",
      code: "E01",
      symptoms: "Observed vibration",
    }),
  ])
).rows[0].id;
await ok("operator_registers_real_incident", !!incident);
await db.query("select record_asset_observation($1,$2,$3,$4,$5,now())", [
  asset.id,
  "hours",
  101,
  "h",
  "Operator meter reading",
]);
await denied("hours_cannot_decrease", () =>
  db.query("select record_asset_observation($1,$2,$3,$4,$5,now())", [
    asset.id,
    "hours",
    99,
    "h",
    "Bad reading",
  ]),
);
await as(ed);
await denied("editor_cannot_set_financial_data", () =>
  db.query("select save_asset_passport($1,'{}',2,true)", [asset.id]),
);
const jobData = {
  asset_id: asset.id,
  incident_id: incident,
  type: "repair",
  title: "Inspect E01",
  priority: "high",
  status: "planned",
  due_at: "2026-11-26T10:00:00Z",
  start_at: "2026-11-26T09:00:00Z",
};
const job = (
  await db.query("select save_work_order($1,$2::jsonb) id", [
    w,
    JSON.stringify(jobData),
  ])
).rows[0].id;
await denied("cannot_forge_completed_status", () =>
  db.query("select save_work_order($1,$2::jsonb)", [
    w,
    JSON.stringify({ ...jobData, status: "completed" }),
  ]),
);
await as(a);
const part = (
  await db.query("select save_spare_part($1,$2::jsonb,null,5) id", [
    w,
    JSON.stringify({
      name: "Test bearing",
      catalogue: "TEST-01",
      minimum: 2,
      compatible_assets: [asset.id],
    }),
  ])
).rows[0].id;
const movement = "00000000-0000-4000-b000-000000000001";
await db.query("select move_spare_part($1,5,$2,$3)", [
  part,
  "Receipt",
  movement,
]);
await db.query("select move_spare_part($1,5,$2,$3)", [
  part,
  "Duplicate receipt",
  movement,
]);
await ok(
  "stock_receipt_is_idempotent",
  (await db.query("select quantity from spare_parts where id=$1", [part]))
    .rows[0].quantity === "5",
);
await as(ed);
await db.query("select reserve_job_part($1,$2,3)", [job, part]);
await denied("reserved_stock_cannot_be_issued", () =>
  db.query("select move_spare_part($1,-3,$2,$3)", [
    part,
    "Over issue",
    "00000000-0000-4000-b000-000000000002",
  ]),
);
const job2 = (
  await db.query("select save_work_order($1,$2::jsonb) id", [
    w,
    JSON.stringify({ ...jobData, title: "Second repair" }),
  ])
).rows[0].id;
await denied("reservation_cannot_overcommit", () =>
  db.query("select reserve_job_part($1,$2,3)", [job2, part]),
);
await denied("invalid_completion_rolls_back", () =>
  db.query("select complete_work_order($1,$2::jsonb,2,1,$3,$4)", [
    job,
    JSON.stringify({ [part]: 6 }),
    "Known cause",
    "Technician solution",
  ]),
);
await ok(
  "failed_repair_keeps_stock",
  (await db.query("select quantity from spare_parts where id=$1", [part]))
    .rows[0].quantity === "5",
);
await db.query("select complete_work_order($1,$2::jsonb,2,1,$3,$4)", [
  job,
  JSON.stringify({ [part]: 3 }),
  "Known cause",
  "Technician solution",
]);
await db.query("select complete_work_order($1,$2::jsonb,2,1,$3,$4)", [
  job,
  JSON.stringify({ [part]: 3 }),
  "Known cause",
  "Duplicate completion",
]);
await ok(
  "repair_consumes_parts_once",
  (await db.query("select quantity from spare_parts where id=$1", [part]))
    .rows[0].quantity === "2",
);
await ok(
  "repair_releases_reservations",
  (await db.query("select * from part_reservations where job_id=$1", [job]))
    .rows.length === 0,
);
await ok(
  "editor_cannot_read_costs",
  (await db.query("select * from maintenance_costs")).rows.length === 0,
);
const knowledge = (
  await db.query("select publish_repair_knowledge($1,$2,$3,true) id", [
    job,
    "E01",
    "mechanical",
  ])
).rows[0].id;
await ok("confirmed_repair_becomes_knowledge", !!knowledge);
await denied("knowledge_not_duplicated", () =>
  db.query("select publish_repair_knowledge($1,$2,$3,true)", [
    job,
    "E01",
    "mechanical",
  ]),
);
await as(a);
const cost = (
  await db.query("select * from maintenance_costs where job_id=$1", [job])
).rows[0];
await ok(
  "repair_costs_use_actual_parts_and_rate",
  cost.parts === "15" && cost.labor === "40",
);
await ok("unentered_external_cost_stays_unknown", cost.external === null);
await db.query("select refresh_maintenance_alerts($1)", [w]);
const count = (await db.query("select count(*) from maintenance_notifications"))
  .rows[0].count;
await db.query("select refresh_maintenance_alerts($1)", [w]);
await ok(
  "notifications_are_deduplicated",
  (await db.query("select count(*) from maintenance_notifications")).rows[0]
    .count === count,
);
await ok("notifications_cover_service_warranty_stock", Number(count) >= 3);
const req = (
  await db.query("select request_spare_purchase($1,4,current_date,$2) id", [
    part,
    "Restock",
  ])
).rows[0].id;
await denied("receipt_requires_approval", () =>
  db.query("select update_spare_purchase($1,$2)", [req, "received"]),
);
await db.query("select update_spare_purchase($1,$2)", [req, "approved"]);
await db.query("select update_spare_purchase($1,$2)", [req, "received"]);
await db.query("select update_spare_purchase($1,$2)", [req, "received"]);
await ok(
  "purchase_receipt_is_atomic_and_once",
  (await db.query("select quantity from spare_parts where id=$1", [part]))
    .rows[0].quantity === "6",
);
await db.query("select attach_work_order_file($1,$2,$3,$4)", [
  job,
  "report.pdf",
  "application/pdf",
  Buffer.from("%PDF-1.4 report").toString("base64"),
]);
await ok(
  "job_attachment_saved",
  (await db.query("select id from maintenance_attachments")).rows.length === 1,
);
await denied("completed_currency_cannot_change", () =>
  db.query("select set_job_costs($1,$2)", [
    job,
    { currency: "USD", external: 0, transport: 0, extra: 0 },
  ]),
);
await denied("stock_nan_rejected", () =>
  db.query("select move_spare_part($1,$2,$3,$4)", [
    part,
    "NaN",
    "Invalid",
    "00000000-0000-4000-b000-000000000099",
  ]),
);
await as(op);
await ok(
  "technical_team_directory_is_scoped",
  (await db.query("select * from maintenance_team($1)", [w])).rows.length === 3,
);
await denied("operator_cannot_attach_job_file", () =>
  db.query("select attach_work_order_file($1,$2,$3,$4)", [
    job,
    "report.pdf",
    "application/pdf",
    Buffer.from("%PDF-1.4 report").toString("base64"),
  ]),
);
await as(b);
await ok(
  "foreign_attachments_invisible",
  (await db.query("select id from maintenance_attachments")).rows.length === 0,
);
await ok(
  "foreign_assets_invisible",
  (await db.query("select * from asset_passports")).rows.length === 0,
);
await ok(
  "foreign_incidents_invisible",
  (await db.query("select * from asset_incidents")).rows.length === 0,
);
await ok(
  "foreign_stock_invisible",
  (await db.query("select * from spare_parts")).rows.length === 0,
);
await denied("foreign_asset_update_denied", () =>
  db.query("select save_asset_passport($1,'{}',2,false)", [asset.id]),
);
await denied("foreign_stock_movement_denied", () =>
  db.query("select move_spare_part($1,1,$2,$3)", [
    part,
    "Foreign",
    "00000000-0000-4000-b000-000000000003",
  ]),
);
await db.exec("reset role;set role anon");
await denied("anonymous_assets_denied", () =>
  db.query("select * from asset_passports"),
);
await db.exec("reset role");
for (const slug of ["heavy-clay", "lumos-led", "verde-pack"]) {
  const demo = structuredClone(p);
  demo.id = slug;
  demo.baseline.factoryId = slug;
  await db.query(
    "insert into business_workspaces(slug,profile,owner_id) values($1,$2,$3)",
    [slug, demo, a],
  );
}
await db.exec("reset role");
await db.exec(
  readFileSync("supabase/admin/apply_researched_demo_profiles.sql", "utf8"),
);
await ok(
  "researched_demo_layouts_are_distinct",
  (
    await db.query(
      "select count(distinct profile->>'layout') n from business_workspaces where slug in ('heavy-clay','lumos-led','verde-pack')",
    )
  ).rows[0].n === 3,
);
await ok(
  "demo_passports_are_explicitly_marked",
  (
    await db.query(
      "select count(*) n from asset_passports a join business_workspaces w on w.id=a.workspace_id where w.slug in ('heavy-clay','lumos-led','verde-pack') and a.data->>'serial' like 'DEMO-%'",
    )
  ).rows[0].n === 18,
);
// Grid and transport stay within the existing Editor baseline/layout capability.
await as(ed);
const gridBefore = (
  await db.query(
    "select profile,revision from business_workspaces where id=$1",
    [w],
  )
).rows[0];
const gridProfile = structuredClone(gridBefore.profile);
gridProfile.initialLayout ??= {
  layout: gridProfile.layout ?? "linear",
  lineName: gridProfile.lineName,
  product: gridProfile.product,
  productVisual: gridProfile.productVisual,
  machines: structuredClone(gridProfile.baseline.machines),
};
gridProfile.layout = "grid";
gridProfile.baseline.factoryId = gridProfile.id;
gridProfile.baseline.gridMetersPerCell = 2;
gridProfile.baseline.machines = gridProfile.baseline.machines.map((m, i) => ({
  ...m,
  position: { col: i, row: 0 },
  ...(i < gridProfile.baseline.machines.length - 1
    ? {
        transport: {
          lengthMeters: 2,
          speedMetersPerMinute: 30,
          distanceMode: "grid",
        },
      }
    : {}),
}));
const gridRevision = (
  await db.query("select save_business($1,$2::jsonb,$3) revision", [
    w,
    JSON.stringify(gridProfile),
    gridBefore.revision,
  ])
).rows[0].revision;
await ok(
  "editor_can_save_grid_and_transport",
  gridRevision === gridBefore.revision + 1,
);
const gridSaved = (
  await db.query("select profile from business_workspaces where id=$1", [w])
).rows[0].profile;
await ok(
  "grid_transport_roundtrips_without_new_permissions",
  gridSaved.baseline.gridMetersPerCell === 2 &&
    gridSaved.baseline.machines[0].transport.lengthMeters === 2,
);
await ok(
  "grid_save_preserves_passport_identity",
  (
    await db.query(
      "select count(*) n from asset_passports where workspace_id=$1",
      [w],
    )
  ).rows[0].n === assets.length,
);
await as(op);
await denied("operator_cannot_save_grid_transport", () =>
  db.query("select save_business($1,$2::jsonb,$3)", [
    w,
    JSON.stringify(gridProfile),
    gridRevision,
  ]),
);
await as(b);
await denied("foreign_admin_cannot_save_grid_transport", () =>
  db.query("select save_business($1,$2::jsonb,$3)", [
    w,
    JSON.stringify(gridProfile),
    gridRevision,
  ]),
);
await db.close();
writeFileSync(
  "reports/maintenance-local.json",
  JSON.stringify(
    { liveSupabase: false, engine: "PGlite", passed: checks.length, checks },
    null,
    2,
  ) + "\n",
);
console.log(checks.length + " maintenance SQL assertions passed.");
