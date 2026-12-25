import { test, expect, type Page } from "@playwright/test";
async function menu(page: Page) {
  // Until the app has drawn itself, the menu button does not exist yet.
  await page.locator(".topbar").waitFor();
  const toggle = page.getByRole("button", { name: "Отвори менюто" });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole("navigation").waitFor();
}
async function navigate(page: Page, name: string) {
  await menu(page);
  const nav = page.getByRole("navigation");
  const item = nav.getByRole("button", { name, exact: true });
  // All but the daily pages wait behind "Още".
  if (!(await item.isVisible()))
    await nav.getByRole("button", { name: "Още", exact: true }).click();
  await item.click();
}
async function selectFactory(page: Page, id: string) {
  await menu(page);
  await page.getByLabel("Избор на фабрика", { exact: true }).selectOption(id);
}
test("LED profile changes data, product, machines and comparison baseline", async ({
  page,
}) => {
  await page.goto("/");
  await selectFactory(page, "lumos-led");
  await expect(page.getByTestId("synthetic-notice")).toBeVisible();
  await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
  await expect(page.locator(".dataset-context")).toContainText(
    "LumosAuto_OEE_SYNTHETIC_after.csv",
  );
  // The days are written as people read them, not as they are stored.
  await expect(page.locator(".dataset-context")).toContainText(/\d+\.\d+\.\d{4} г\. – /);
  await expect(
    page.getByText("20 смени", { exact: false }).first(),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("lumos-overview.png"),
    fullPage: true,
    animations: "disabled",
  });
  await navigate(page, "Фабричен симулатор");
  await expect(page.locator(".factory-panel")).toContainText("LUMOS AUTO");
  await expect(
    page.getByRole("group", { name: /LED крушки: производствена линия/ }),
  ).toBeVisible();
  await expect(page.locator(".factory-viewport")).toContainText(
    "PCB подготовка",
  );
  await expect(page.locator(".factory-viewport")).not.toContainText(
    "Екструзия",
  );
  await page.screenshot({
    path: test.info().outputPath("lumos-simulator.png"),
    fullPage: true,
    animations: "disabled",
  });
  await navigate(page, "Scenario Lab");
  await page
    .getByRole("button", { name: "Сравни сценария", exact: true })
    .click();
  const table = page
    .locator("section")
    .filter({
      has: page.getByRole("heading", {
        name: "Базов срещу алтернативен сценарий",
      }),
    })
    .getByRole("table");
  await expect(
    table.getByRole("row").filter({ hasText: "Добра продукция" }),
  ).toContainText("0 бр.");
  await page.reload();
  await expect(page.getByTestId("synthetic-notice")).toBeVisible();
});
test("data manager lists and validates labelled LED files", async ({
  page,
}) => {
  await page.goto("/");
  await selectFactory(page, "lumos-led");
  await navigate(page, "Смени");
  await expect(
    page.getByText("LumosAuto_OEE_SYNTHETIC_before.csv", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Профил на LED линията · JSON" }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Panos Ntoas");
  await selectFactory(page, "heavy-clay");
  await navigate(page, "Обзор");
  await expect(page.getByTestId("synthetic-notice")).toHaveCount(0);
  await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
  await expect(page.locator(".dataset-context")).toContainText(
    "OEEdataset_afterLSS.csv",
  );
  await expect(
    page
      .getByRole("region", { name: "Къде губите" })
      .getByText("64,3%", { exact: true }),
  ).toBeVisible();
});
test("profile menu supports keyboard, settings and outside dismissal", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", {
    name: "Меню на профила",
    exact: true,
  });
  await trigger.click();
  await expect(
    page.getByRole("menu", { name: "Бързи действия за профила" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.press("ArrowDown");
  await page.getByRole("menuitem", { name: "Настройки", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Настройки.", exact: true }),
  ).toBeVisible();
  await trigger.click();
  await page.getByRole("main").click({ position: { x: 2, y: 2 } });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
});

test.beforeEach(async ({ page }) => {
  await page.addLocatorHandler(
    page.getByRole("button", {
      name: "Разбрах, използвам базови машини",
      exact: true,
    }),
    async (locator) => {
      await locator.click();
    },
  );
});
