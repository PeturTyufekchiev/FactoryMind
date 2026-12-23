import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { maintenanceLists } from "../../src/domain/maintenance";
import { companies, mockOperator } from "./fixtures";
export async function mockMaintenance(
  page: Page,
  role: "administrator" | "editor" | "operator" = "administrator",
  files: Record<string, unknown> = {},
) {
  await mockOperator(page, role);
  const workspace = "00000000-0000-4000-c000-000000000001",
    assetId = "00000000-0000-4000-c000-000000000002";
  const profile = JSON.parse(
    readFileSync(
      new URL(
        "../../public/data/lumos-led/factory.lumos-led.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const tables: Record<string, Record<string, unknown>[]> = Object.fromEntries(
    [
      "asset_passports",
      "asset_incidents",
      "work_orders",
      "spare_parts",
      "part_reservations",
      "asset_observations",
      "maintenance_knowledge",
      "maintenance_notifications",
      "notification_reads",
      "maintenance_costs",
      "part_prices",
      "asset_finance",
      "stock_movements",
      "purchase_requests",
      "maintenance_attachments",
      "machine_manuals",
      "knowledge_votes",
    ].map((name) => [name, []]),
  );
  tables.asset_passports = [
    {
      id: assetId,
      workspace_id: workspace,
      machine_id: profile.baseline.machines[0].id,
      name: "Тестова машина",
      manufacturer: "Test Maker",
      model: "TEST-1",
      active: true,
      revision: 1,
      data: { hours: 100, warrantyEnd: "2027-12-31" },
      created_at: "2026-11-25T08:00:00Z",
    },
  ];
  let activeFiles = files,
    revision = 1;
  const calls: string[] = [];
  await page.route("**/rest/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const name = url.pathname.split("/").pop()!;
    if (url.pathname.includes("/rpc/")) {
      if (name === "save_business") {
        const body = route.request().postDataJSON();
        Object.assign(profile, body.p_profile);
        if (body.p_csv_files) activeFiles = body.p_csv_files;
        return route.fulfill({ json: ++revision });
      }
      if (name === "my_business_access")
        return route.fulfill({ json: [{ workspace_id: workspace, role }] });
      if (name === "can_create_business") return route.fulfill({ json: false });
      if (name === "unread_maintenance_notices")
        return route.fulfill({
          json: tables.maintenance_notifications.filter(
            (n) => !tables.notification_reads.some((r) => r.notification_id === n.id),
          ).length,
        });
      if (name === "maintenance_scheduler_status")
        return route.fulfill({ json: true });
      if (name === "maintenance_team")
        return route.fulfill({
          json: [
            {
              user_id: "00000000-0000-4000-a000-000000000099",
              display_name: "Тестов техник",
            },
          ],
        });
      if (
        [
          "save_asset_passport",
          "register_asset_incident",
          "save_work_order",
          "save_spare_part",
          "move_spare_part",
          "reserve_job_part",
          "complete_work_order",
          "publish_repair_knowledge",
          "set_job_costs",
          "set_part_price_source",
          "refresh_maintenance_alerts",
          "mark_maintenance_notification",
          "record_asset_observation",
        ].includes(name)
      ) {
        calls.push(name);
        const body = route.request().postDataJSON();
        let result: unknown = null;
        if (name === "save_asset_passport") {
          if (body.p_finance)
            tables.asset_finance = [{ asset_id: assetId, data: body.p_data }];
          else {
            tables.asset_passports[0].data = body.p_data;
            tables.asset_passports[0].revision =
              Number(tables.asset_passports[0].revision) + 1;
          }
        }
        if (name === "register_asset_incident") {
          result = crypto.randomUUID();
          tables.asset_incidents.push({
            ...body.p_data,
            id: result,
            asset_id: body.p_asset,
            workspace_id: workspace,
          });
          tables.maintenance_notifications.push({
            id: crypto.randomUUID(),
            workspace_id: workspace,
            asset_id: body.p_asset,
            title: `Авария: Тестова машина · ${body.p_data.description}`,
            category: "incident",
            dedup_key: `incident:${result}`,
            priority: body.p_data.severity,
            created_at: new Date().toISOString(),
          });
        }
        if (name === "save_work_order") {
          result = body.p_id || crypto.randomUUID();
          const existing = tables.work_orders.find((j) => j.id === result);
          const job = {
            ...body.p_data,
            id: result,
            workspace_id: workspace,
            number: tables.work_orders.length + 1,
            created_at: new Date().toISOString(),
            completed_at: null,
          };
          if (existing) Object.assign(existing, job);
          else tables.work_orders.push(job);
        }
        if (name === "save_spare_part") {
          result = body.p_id || crypto.randomUUID();
          tables.spare_parts.push({
            ...body.p_data,
            id: result,
            workspace_id: workspace,
            quantity: 0,
          });
          if (body.p_price !== null)
            tables.part_prices.push({
              part_id: result,
              unit_price: body.p_price,
              currency: body.p_currency,
            });
        }
        if (name === "move_spare_part") {
          const part = tables.spare_parts.find((p) => p.id === body.p_part)!;
          part.quantity = Number(part.quantity) + body.p_quantity;
          tables.stock_movements.push({
            id: crypto.randomUUID(),
            part_id: body.p_part,
            quantity: body.p_quantity,
            reason: body.p_reason,
            created_at: new Date().toISOString(),
          });
        }
        if (name === "reserve_job_part")
          tables.part_reservations = [
            {
              job_id: body.p_job,
              part_id: body.p_part,
              quantity: body.p_quantity,
            },
          ];
        if (name === "complete_work_order") {
          const job = tables.work_orders.find((j) => j.id === body.p_job)!;
          Object.assign(job, {
            status: "completed",
            final_cause: body.p_cause,
            solution: body.p_solution,
            labor_hours: body.p_hours,
            duration_hours: body.p_duration,
            completed_at: new Date().toISOString(),
          });
          for (const [id, qty] of Object.entries(body.p_used)) {
            const part = tables.spare_parts.find((p) => p.id === id)!;
            part.quantity = Number(part.quantity) - Number(qty);
            tables.stock_movements.push({
              id: crypto.randomUUID(),
              job_id: job.id,
              part_id: id,
              quantity: -Number(qty),
              reason: "Used in repair",
              created_at: new Date().toISOString(),
            });
          }
          tables.part_reservations = [];
          tables.maintenance_costs.push({
            job_id: job.id,
            currency: "EUR",
            parts: 15,
            labor: 40,
            external: null,
            transport: null,
            extra: null,
            estimated_loss: null,
            parts_snapshot: [],
          });
        }
        if (name === "publish_repair_knowledge") {
          const job = tables.work_orders.find((j) => j.id === body.p_job)!;
          result = crypto.randomUUID();
          tables.maintenance_knowledge.push({
            id: result,
            job_id: body.p_job,
            workspace_id: workspace,
            manufacturer: "Test Maker",
            model: "TEST-1",
            code: body.p_code,
            category: body.p_category,
            symptoms: job.description,
            cause: job.final_cause,
            solution: job.solution,
            confirmed: body.p_confirmed,
          });
        }
        if (
          name === "refresh_maintenance_alerts" &&
          !tables.maintenance_notifications.length
        )
          tables.maintenance_notifications.push({
            id: crypto.randomUUID(),
            workspace_id: workspace,
            asset_id: assetId,
            title: "Планирана профилактика",
            category: "service",
            priority: "medium",
            created_at: new Date().toISOString(),
          });
        if (name === "mark_maintenance_notification")
          tables.notification_reads.push({ notification_id: body.p_id });
        if (name === "record_asset_observation")
          tables.asset_observations.push({
            id: crypto.randomUUID(),
            asset_id: body.p_asset,
            metric: body.p_metric,
            value: body.p_value,
            unit: body.p_unit,
            source: body.p_source,
            measured_at: body.p_date,
          });
        return route.fulfill({ json: result });
      }
      return route.fallback();
    }
    if (name === "business_workspaces")
      return companies(route, [
        { id: workspace, profile, csv_files: activeFiles, revision },
      ]);
    if (name in tables) {
      if (
        role !== "administrator" &&
        ["asset_finance", "part_prices", "maintenance_costs"].includes(name)
      )
        throw Error("Non-admin requested financial table");
      // The server gives the rows of one company, and only when it is asked that way.
      const { parent } = (Object.values(maintenanceLists) as { table: string; parent?: string }[])
        .find((l) => l.table === name) ?? {};
      if (Object.values(maintenanceLists).some((l) => l.table === name) &&
        url.searchParams.get(`${parent ? `${parent}.` : ""}workspace_id`) !== `eq.${workspace}`)
        throw Error(`${name} was asked for every company`);
      // The bell asks for each notice together with the person's own reading of it.
      if (url.searchParams.get("select")?.includes(",notification_reads("))
        return route.fulfill({
          json: tables[name]
            .filter((n) => String(n.created_at) > (url.searchParams.get("created_at")?.replace("gt.", "") ?? ""))
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
            .map((n) => ({
            ...n,
            notification_reads: tables.notification_reads.filter((r) => r.notification_id === n.id),
          })),
        });
      return route.fulfill({ json: tables[name] });
    }
    return route.fallback();
  });
  await page.reload();
  await page.goto("/#maintenance");
  return { tables, calls, workspace, assetId };
}
