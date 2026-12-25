import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { mockOperator, workspaceIds } from "./fixtures";
import { clayFactory } from "../../src/domain/factories";
import { mockMaintenance } from "./maintenance-fixture";

test("ready Heavy Clay scenario validates, compares, writes config and result under RLS owner and reloads into its list", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockOperator(page, "operator");
  const owner = "00000000-0000-4000-a000-000000000099";
  let savedScenario: Record<string, unknown> | undefined,
    savedResult: Record<string, unknown> | undefined;
  await page.route("**/rest/v1/simulation_scenarios*", async (route) => {
    if (route.request().method() === "POST") {
      savedScenario = {
        ...route.request().postDataJSON(),
        id: "00000000-0000-4000-e000-000000000031",
        created_at: "2026-11-26T09:00:00Z",
      };
      await route.fulfill({ status: 201, json: savedScenario });
    } else await route.fulfill({ json: savedScenario ? [savedScenario] : [] });
  });
  await page.route("**/rest/v1/simulation_results*", async (route) => {
    if (route.request().method() === "POST") {
      savedResult = route.request().postDataJSON();
      await route.fulfill({ status: 201, json: null });
    } else
      await route.fulfill({
        json: savedResult
          ? [
              {
                ...savedResult,
                id: "00000000-0000-4000-e000-000000000032",
                created_at: "2026-11-26T09:00:01Z",
              },
            ]
          : [],
      });
  });
  await page.goto("/#scenarios");
  const transport = page.getByRole("button", {
    name: "Транспорт в личния сценарий",
    exact: true,
  });
  await expect(transport).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByLabel("Сценарий · дължина на лента 1", { exact: true }),
  ).toBeHidden();
  await transport.click();
  await expect(transport).toHaveAttribute("aria-expanded", "true");
  const file = readFileSync(
    new URL(
      "../../public/data/scenarios/HeavyClay-demo-simulation.json",
      import.meta.url,
    ),
  );
  await page
    .getByLabel("Импортирай сценарий JSON", { exact: true })
    .setInputFiles({
      name: "HeavyClay-demo-simulation.json",
      mimeType: "application/json",
      buffer: file,
    });
  await expect(page.getByLabel("Име на сценария", { exact: true })).toHaveValue(
    /Heavy Clay/,
  );
  await page
    .getByRole("button", { name: "Сравни сценария", exact: true })
    .click();
  const comparison = page.locator(".scenario-comparison-result");
  await expect(comparison).toBeVisible();
  await expect
    .poll(() => comparison.evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(180);
  await page
    .getByRole("button", { name: "Запази личен сценарий", exact: true })
    .click();
  await expect(
    page.getByText(
      "Сценарият и сравнителният резултат са записани в Supabase под вашия профил.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Моите сценарии", exact: true })
      .locator(".scenario-row-name")
      .filter({ hasText: "Heavy Clay" }),
  ).toBeVisible();
  expect(savedScenario?.owner_id).toBe(owner);
  expect(
    (savedScenario?.configuration as { factoryId: string }).factoryId,
  ).toBe("heavy-clay");
  expect(savedResult?.scenario_id).toBe("00000000-0000-4000-e000-000000000031");
  const savedComparison = savedResult?.result as {
    kind: string;
    factoryId: string;
    baseline: { good: number };
    state: { good: number };
  };
  expect(savedComparison.kind).toBe("scenario-comparison");
  expect(savedComparison.factoryId).toBe("heavy-clay");
  expect(savedComparison.baseline.good).toBeGreaterThanOrEqual(0);
  expect(savedComparison.state.good).toBeGreaterThanOrEqual(0);
});

test("machine passport shows manufacturer search links beside protected PDF upload", async ({
  page,
}) => {
  await mockMaintenance(page, "editor");
  await expect(
    page.getByRole("heading", { name: /^Сервиз/ }),
  ).toBeVisible();
  await expect(
    page.getByText("Документация за машината", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Google", exact: true }).first(),
  ).toHaveAttribute("href", /google\.com\/search/);
  await expect(
    page.getByRole("button", { name: "Преглед PDF", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel(/Ръководство за/)).toBeEnabled();
});

test("an operator sees by name who shared a scenario", async ({ page }) => {
  await mockOperator(page, "operator");
  const colleague = "00000000-0000-4000-a000-000000000077";
  await page.route("**/rest/v1/simulation_scenarios*", (route) =>
    route.fulfill({
      json: [
        {
          id: "00000000-0000-4000-e000-000000000041",
          name: "Две преси",
          configuration: { ...clayFactory.baseline, factoryId: "heavy-clay" },
          owner_id: colleague,
          shared: true,
          workspace_id: workspaceIds["heavy-clay"],
          created_at: "2026-11-26T09:00:00Z",
        },
      ],
    }),
  );
  // As on the server: the full member list is for administrators, the names are for every member.
  await page.route("**/rest/v1/rpc/list_business_members", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/rest/v1/rpc/maintenance_team", (route) =>
    route.fulfill({ json: [{ user_id: colleague, display_name: "Мария Иванова" }] }),
  );
  await page.goto("/#scenarios");
  await expect(
    page.locator(".scenario-row").filter({ hasText: "Две преси" }),
  ).toContainText("Мария Иванова");
});
