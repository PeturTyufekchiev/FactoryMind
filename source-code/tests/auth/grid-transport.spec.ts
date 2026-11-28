import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";

test("factory-specific themes stay separate, are translated and presets cannot apply a custom palette", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("lumos-led");
  await expect(page.locator(".workspace")).toContainText("Lumos");
  await page.getByRole("button", { name: /Прецизност Син/ }).click();
  await expect(
    page.getByRole("button", { name: "Приложи моята тема", exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("verde-pack");
  await expect(page.locator(".workspace")).toContainText("Verde");
  await page.getByRole("button", { name: /Гора Изумруден/ }).click();
  await page.getByRole("button", { name: "Светла", exact: true }).click();
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("lumos-led");
  await expect(page.locator("html")).toHaveAttribute(
    "data-design",
    "precision",
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page
    .getByLabel("Език на интерфейса", { exact: true })
    .selectOption("en");
  await expect(
    page.getByRole("button", { name: /Precision Blue/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Custom theme Your/ }),
  ).toBeVisible();
  await page
    .getByLabel("Select factory", { exact: true })
    .selectOption("verde-pack");
  await expect(page.locator("html")).toHaveAttribute("data-design", "forest");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "forest");
});

test("editor places machines on the grid, saves transport and compares a personal transport scenario", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockOperator(page, "editor");
  await page.goto("/#settings");
  await page.getByRole("button", { name: /Грид редактор Свободни/ }).click();
  const board = page.getByLabel("Грид за подреждане на машините", {
    exact: true,
  });
  await expect(board).toBeVisible();
  await board.locator('[data-col="0"][data-row="0"]').click();
  await board.locator('[data-col="0"][data-row="3"]').click();
  await expect(
    page.getByLabel("Ред на избраната машина", { exact: true }),
  ).toHaveValue("4");
  await expect(
    page.getByLabel("Дължина на лента 1", { exact: true }),
  ).toHaveValue("4");
  await page.getByLabel("Метри на клетка", { exact: true }).fill("5");
  await expect(
    page.getByLabel("Дължина на лента 1", { exact: true }),
  ).toHaveValue("20");
  await page
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Грид редактор Свободни/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByLabel("Изображение на машина 1", { exact: true })
    .selectOption("mixer");
  await expect(
    page.locator("#factory-layout svg[data-layout=grid]"),
  ).toBeVisible();
  const labels = await page
    .getByLabel("Изображение на машина 1", { exact: true })
    .locator("option")
    .allTextContents();
  expect(labels).toEqual(
    [...labels].sort((a, b) =>
      a.localeCompare(b, "bg-BG", { numeric: true, sensitivity: "base" }),
    ),
  );
  await page
    .locator(".grid-layout-editor")
    .screenshot({
      path: test.info().outputPath("grid-editor.png"),
      animations: "disabled",
    });
  await page.goto("/#scenarios");
  await page
    .getByRole("button", { name: "Транспорт в личния сценарий", exact: true })
    .click();
  await page.getByLabel("Планирано време", { exact: true }).fill("1");
  await page
    .getByLabel("Сценарий · дължина на лента 1", { exact: true })
    .fill("100");
  await page
    .getByRole("button", { name: "Сравни сценария", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Базов срещу алтернативен сценарий",
      exact: true,
    }),
  ).toBeVisible();
});

test("operator can inspect the grid but cannot move or save company machines", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await page.getByRole("button", { name: /Грид редактор Свободни/ }).click();
  await page
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await mockOperator(page, "operator");
  await page.goto("/#settings");
  await expect(
    page.getByLabel("Колона на избраната машина", { exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByLabel("Метри на клетка", { exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Запази подредбата", exact: true }),
  ).toHaveCount(0);
});

test("mobile grid editor keeps overflow inside the scrollable board", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockOperator(page, "editor");
  await page.goto("/#settings");
  await page.getByRole("button", { name: /Грид редактор Свободни/ }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page
    .locator(".grid-layout-editor")
    .screenshot({
      path: test.info().outputPath("mobile-grid-editor.png"),
      animations: "disabled",
    });
});
