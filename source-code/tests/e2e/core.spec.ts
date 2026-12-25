import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
async function navigate(page: import("@playwright/test").Page, name: string) {
  // Until the app has drawn itself, the menu button does not exist yet.
  await page.locator(".topbar").waitFor();
  const menu = page.getByRole("button", { name: "Отвори менюто" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("navigation").waitFor();
  const nav = page.getByRole("navigation");
  const item = nav.getByRole("button", { name, exact: true });
  // All but the daily pages wait behind "Още".
  if (!(await item.isVisible()))
    await nav.getByRole("button", { name: "Още", exact: true }).click();
  await item.click();
}
test("verified data, dataset switching and empty date filters", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Обзор." }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Къде губите" })
      .getByText("64,3%", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
  // The three losses close the ring exactly where the good part ends, the biggest one first.
  const arcs = await page.locator(".pulse-loss").evaluateAll((all) =>
    all.map((arc) => ({
      size: parseFloat(arc.getAttribute("stroke-dasharray")!),
      start: -parseFloat(arc.getAttribute("stroke-dashoffset")!),
    })),
  );
  const ring = 2 * Math.PI * 52,
    end = arcs[2].start + arcs[2].size;
  expect(arcs).toHaveLength(3);
  expect(arcs[0].size).toBeGreaterThanOrEqual(arcs[1].size);
  expect(arcs[1].size).toBeGreaterThanOrEqual(arcs[2].size);
  expect(arcs[0].start / ring).toBeCloseTo(0.643, 1);
  expect(Math.abs(end - ring)).toBeLessThan(0.1);
  // The chart and the filters wait behind one button.
  await expect(page.locator(".recharts-area-curve")).toHaveCount(0);
  await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
  await expect(page.locator(".recharts-area-curve")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("overview.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Преди LSS", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Къде губите" })
      .getByText("59,1%", { exact: true }),
  ).toBeVisible();
  // On phones the dates are folded behind this button.
  const filters = page.getByRole("button", { name: "Филтри", exact: true });
  if (await filters.isVisible()) await filters.click();
  await page.getByLabel("Начална дата").fill("2027-01-01");
  await expect(
    page
      .getByRole("region", { name: "Къде губите" })
      .getByText("Няма смени в избрания период"),
  ).toBeVisible();
});
test("factory flow, manual breakdown, reset and product balance", async ({
  page,
}) => {
  await page.goto("/");
  await navigate(page, "Фабричен симулатор");
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  // The first "Авария" is the state legend; the last one adds the breakdown.
  await page
    .getByRole("button", { name: "Авария", exact: true })
    .last()
    .click();
  await page
    .getByRole("dialog", { name: /^Авария: / })
    .getByRole("button", { name: "Продължи симулацията", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Дневник на симулираните инциденти" }),
  ).toBeVisible();
  await expect(page.getByText("БАЛАНСЪТ Е СПАЗЕН")).toBeVisible();
  await page.getByRole("button", { name: "Пауза", exact: true }).click();
  await expect(page.locator(".factory-viewport")).not.toHaveClass(/is-moving/);
  await page.getByLabel("Нулирай симулацията").click();
  await expect(page.getByText("ГОТОВНОСТ", { exact: true })).toBeVisible();
});
test("scenario comparison, invalid values and local persistence", async ({
  page,
}) => {
  await page.goto("/");
  await navigate(page, "Scenario Lab");
  await page.getByRole("button", { name: "Сравни сценария" }).click();
  await expect(
    page.getByRole("heading", { name: "Базов срещу алтернативен сценарий" }),
  ).toBeVisible();
  await expect(page.getByText("Без промяна в годната продукция")).toBeVisible();
  // The ranking comes into view, its best row is marked and its values can be tried.
  await page.getByRole("button", { name: /^Оцени \d+ варианта$/ }).click();
  await expect(page.getByRole("heading", { name: /^Класация/ })).toBeInViewport();
  await expect(page.locator("tr.best .success-text").first()).toHaveText(/^\+\d/);
  await page.locator("tr.best").getByRole("button", { name: "Зареди" }).click();
  await expect(
    page.getByRole("heading", { name: "Параметри на експеримента" }),
  ).toBeInViewport();
  await page.getByRole("button", { name: "Сравни сценария" }).click();
  await expect(page.getByText("Повече годна продукция")).toBeInViewport();
  await page.getByLabel("Планирано време", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Сравни сценария" }).click();
  await expect(
    page.getByText("Периодът трябва да е между 0 и 1440 минути.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Планирано време", { exact: true }).fill("30");
  await page.getByRole("button", { name: "Запази локално" }).click();
  await expect(
    page.getByText("Сценарият е записан само в този браузър."),
  ).toBeVisible();
  await page.reload();
  await navigate(page, "Scenario Lab");
  const kept = page
    .locator(".scenario-row-name")
    .filter({ hasText: "Моят сценарий" });
  await expect(kept).toBeVisible();
  // One press does not throw it away: the question can be refused.
  const bin = page.getByRole("button", { name: "Изтрий Моят сценарий" });
  page.once("dialog", (d) => void d.dismiss());
  await bin.click();
  await expect(kept).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await bin.click();
  await expect(kept).toHaveCount(0);
});
test("admin functions are unavailable in reference mode and layout fits viewport", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await page.locator(".topbar").waitFor();
  const toggle = page.getByRole("button", { name: "Отвори менюто" });
  if (await toggle.isVisible()) await toggle.click();
  const analysis = nav.getByRole("button", {
    name: "Производствен анализ",
    exact: true,
  });
  // The menu starts with the daily pages; the rest unfold under "Още".
  await expect(analysis).toHaveCount(0);
  await nav.getByRole("button", { name: "Още", exact: true }).click();
  await expect(analysis).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "Финансов анализ", exact: true }),
  ).toHaveCount(0);
  await page.goto("/#finance");
  await expect(
    page.getByRole("heading", {
      name: "Страницата не е достъпна за тази роля",
    }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
});

test("local CSV preview validates the real schema and prevents unauthorized import", async ({
  page,
}) => {
  await page.goto("/");
  await navigate(page, "Смени");
  await page
    .locator("input[type=file]")
    .setInputFiles(
      fileURLToPath(
        new URL("../../public/data/OEEdataset.csv", import.meta.url),
      ),
    );
  await expect(
    page.getByRole("heading", { name: "Преглед · OEEdataset.csv" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Запиши нова версия в базата" }),
  ).toBeDisabled();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "broken.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Date,WrongColumn\n1/1/26,3"),
    });
  await expect(
    page.getByText("Липсваща или повторена колона: shiftDate", { exact: true }),
  ).toBeVisible();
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
