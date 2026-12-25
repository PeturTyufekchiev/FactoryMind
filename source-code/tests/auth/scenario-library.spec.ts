import { test, expect } from "@playwright/test";
import { clayFactory } from "../../src/domain/factories";
import { runSimulation } from "../../src/domain/simulation";
import { mockOperator } from "./fixtures";

test("a library that did not load does not claim to be empty", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.route("**/rest/v1/simulation_scenarios*", (r) =>
    r.fulfill({ status: 500, json: { message: "boom" } }),
  );
  await page.goto("/#scenarios");
  await expect(
    page.getByRole("alert").filter({ hasText: "Сценариите не се заредиха" }),
  ).toBeVisible();
  await expect(page.getByText(/Още нямате запазени сценарии/)).toHaveCount(0);
  await expect(page.getByText(/Колегите още не са споделили/)).toHaveCount(0);
});

test("an empty history says so, and a long scenario name fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockOperator(page, "administrator");
  await page.route("**/rest/v1/simulation_results*", (r) => r.fulfill({ json: [] }));
  await page.route("**/rest/v1/simulation_scenarios*", (r) =>
    r.fulfill({
      json: [
        {
          id: "00000000-0000-4000-e000-000000000001",
          name: "По-бърза опаковка с втори оператор на края на линията",
          configuration: clayFactory.baseline,
          created_at: "2026-12-01T08:00:00Z",
          owner_id: "00000000-0000-4000-a000-000000000099",
          shared: false,
          workspace_id: null,
        },
      ],
    }),
  );
  await page.goto("/#scenarios");
  await expect(page.locator(".scenario-row").first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.evaluate(() => (location.hash = "simulator"));
  await page.getByRole("button", { name: "Зареди историята" }).click();
  await expect(
    page.getByText("Още няма запазени резултати за тази фабрика."),
  ).toBeVisible();
});

test("the live comparison runs both lines for the scenario's own time", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.goto("/#scenarios");
  await page.getByLabel("Планирано време", { exact: true }).fill("10");
  await page.locator("td input").first().fill("20");
  await page.evaluate(() => (location.hash = "simulator"));
  const section = page.locator(".live-comparison-section");
  await section.locator("summary").click();
  await expect(section.locator(".live-clock")).toContainText("/ 10:00");
  await expect(section.locator(".live-difference")).toHaveText("Наравно");
  await section.getByLabel("Скорост на сравнението").selectOption("300");
  await section.getByRole("button", { name: "Пусни двете" }).click();
  await expect(section.locator(".live-clock")).toContainText("10:00 / 10:00", {
    timeout: 15000,
  });
  // Ten minutes of the base line, not its own full time.
  const { good } = runSimulation({
    ...clayFactory.baseline,
    durationMinutes: 10,
  });
  await expect(section.locator(".live-lane header").first()).toContainText(
    `${good} годни`,
  );
});

test("a refused share takes the tick back and says why", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.route("**/rest/v1/simulation_scenarios*", (r) =>
    r.request().method() === "PATCH"
      ? r.fulfill({ status: 403, json: { code: "42501", message: "refused" } })
      : r.fulfill({
          json: [
            {
              id: "00000000-0000-4000-e000-000000000001",
              name: "Нощна смяна",
              configuration: clayFactory.baseline,
              created_at: "2026-12-01T08:00:00Z",
              owner_id: "00000000-0000-4000-a000-000000000099",
              shared: false,
              workspace_id: null,
            },
          ],
        }),
  );
  await page.goto("/#scenarios");
  const library = page.locator(".scenario-library");
  const tick = library.getByRole("checkbox").first();
  await expect(tick).not.toBeChecked();
  await tick.click();
  // The list is read again after the refusal, and the reason outlives that.
  await expect(library.getByRole("alert")).toBeVisible();
  await expect(tick).not.toBeChecked();
  await expect(library.getByText("Обнови", { exact: true })).toBeVisible();
  await expect(library.getByRole("alert")).toBeVisible();
});

test("only another time or seed is not a comparison, and the note says so", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.goto("/#scenarios");
  await page.getByLabel("Планирано време", { exact: true }).fill("10");
  await page.evaluate(() => (location.hash = "simulator"));
  const section = page.locator(".live-comparison-section");
  await section.locator("summary").click();
  await expect(section).toContainText("Времето и seed важат и за двете");
  await expect(section.getByRole("button", { name: "Пусни двете" })).toHaveCount(0);
});
