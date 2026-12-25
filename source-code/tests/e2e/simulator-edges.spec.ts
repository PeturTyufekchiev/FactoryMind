import { expect, test, type Page } from "@playwright/test";

const factorySelect = (page: Page) => page.getByLabel("Избор на фабрика").first();
const machine = (page: Page, order: number) =>
  page.locator(`.factory-panel [data-order="${order}"]`);
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const dialogTitle = (page: Page) => page.getByRole("heading", { name: /^Авария: / });
test.beforeEach(({ page }) =>
  // The note about base machines may come up over any of these screens.
  page.addLocatorHandler(
    page.getByRole("button", { name: "Разбрах, използвам базови машини" }),
    (button) => button.click(),
  ),
);
/** The machine's own button; the legend under the line has one with the same name. */
const breakDown = (page: Page) =>
  page.locator(".sim-detail-grid").getByRole("button", { name: "Авария", exact: true }).click();
/** The page keeps its content; a crash leaves the error screen in its place. */
const stands = (page: Page) =>
  expect(page.getByRole("heading", { name: "Фабрика в движение" })).toBeVisible();

test("going back to the base values works from a scenario with fewer machines", async ({ page }) => {
  await page.goto("/#scenarios");
  const file = await page.request.get("/data/scenarios/HeavyClay-demo-simulation.json");
  const { configuration } = await file.json();
  configuration.machines = configuration.machines.slice(0, 3);
  configuration.machines[2].buffer = 0;
  delete configuration.machines[2].transport;
  delete configuration.scenarioBreakdown;
  await page.evaluate((config) => {
    localStorage.setItem(
      "factorymind.scenarios",
      JSON.stringify([{ id: "old", name: "Стара линия", config, created: "2026-12-01T08:00:00Z" }]),
    );
  }, configuration);
  await page.reload();
  await page.getByRole("button", { name: /Стара линия/ }).first().click();
  await press(page, "В симулатора");
  await expect(page.locator(".factory-panel [data-order]")).toHaveCount(3);
  await press(page, "Върни базовите стойности");
  await expect(page.locator(".factory-panel [data-order]")).not.toHaveCount(3);
  await stands(page);
});

test("a finished run takes no new breakdown and does not announce one", async ({ page }) => {
  await page.goto("/#scenarios");
  await page.getByLabel("Планирано време", { exact: true }).fill("1");
  await press(page, "В симулатора");
  await page.getByRole("switch", { name: "Пауза при авария" }).click();
  await page.getByLabel("Скорост на симулацията").selectOption("300");
  await press(page, "Старт");
  await press(page, "Към симулатора");
  await breakDown(page);
  await expect(page.getByText("Симулацията е завършена.", { exact: false })).toBeVisible();
  await expect(dialogTitle(page)).toHaveCount(0);
});

test("a breakdown of no length is refused without announcing one", async ({ page }) => {
  await page.goto("/#simulator");
  await page.getByLabel("Продължителност на инцидента", { exact: true }).fill("0");
  await breakDown(page);
  await expect(page.getByText("Невалиден инцидент.")).toBeVisible();
  await expect(dialogTitle(page)).toHaveCount(0);
});

test("the notice names the machine that just stopped, not one already standing", async ({ page }) => {
  await page.goto("/#simulator");
  const shown = page.locator(".sim-detail-grid h2").first();
  for (const [order, name] of [[2, "Рязане"], [5, "Изпичане"], [3, "Подреждане"]] as const) {
    await machine(page, order).click();
    await expect(shown).toHaveText(name);
    await breakDown(page);
    await expect(dialogTitle(page)).toBeVisible();
    // The page may choose another machine right after the notice comes up.
    await page.waitForTimeout(300);
    await expect(dialogTitle(page)).toHaveText(`Авария: ${name}`);
    await press(page, "Затвори известието за авария");
  }
});

test("changing the factory while the simulator is open keeps the page", async ({ page }) => {
  await page.goto("/#simulator");
  await stands(page);
  const values = await factorySelect(page).locator("option").evaluateAll((o) =>
    o.map((x) => (x as HTMLOptionElement).value),
  );
  expect(values.length).toBeGreaterThan(1);
  // On a phone the choice of factory is inside the menu, which closes after each choice.
  const menu = page.getByRole("button", { name: "Отвори менюто" });
  for (const value of [...values, ...values].filter((v) => !v.startsWith("__"))) {
    if (await menu.isVisible()) await menu.click();
    await factorySelect(page).selectOption(value);
    await stands(page);
  }
});

for (const typed of ["7", "29", "55.5"])
  test(`a percentage of ${typed} stays as typed`, async ({ page }) => {
    await page.goto("/#scenarios");
    for (const label of ["Процент брак", "Допустимо увеличение на капацитет · %", "Допустимо съкращаване на ремонт · %"]) {
      const input = page.getByLabel(label, { exact: true }).last();
      await input.fill("");
      await input.pressSequentially(typed);
      await expect(input).toHaveValue(typed);
    }
  });

test("a scenario file without machines is refused in plain words", async ({ page }) => {
  await page.goto("/#scenarios");
  const choose = (text: string) =>
    page.getByLabel("Импортирай сценарий JSON").setInputFiles({
      name: "scenario.json",
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
  for (const text of ['{"name":"x","configuration":{}}', "не е json", "null"]) {
    await choose(text);
    const error = page.getByText("Сценарият не е зареден:", { exact: false });
    await expect(error).toBeVisible();
    await expect(error).not.toContainText(/[a-z]{4,}/);
  }
});
