import { test, expect } from "@playwright/test";
import { choosePicture, mockOperator, openSettings } from "./fixtures";
for (const mobile of [false, true])
  test.describe(mobile ? "mobile line editor" : "desktop line editor", () => {
    test.use({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 1000 },
    });
    test("admin edits layout, order and product and restores after reload (mocked Auth)", async ({
      page,
    }) => {
      await mockOperator(page, "administrator");
      await openSettings(page, "line");
      const editor = page.locator("#factory-layout");
      await editor.scrollIntoViewIfNeeded();
      await editor
        .getByRole("button", { name: "U-образна линия", exact: false })
        .click();
      await editor
        .getByRole("button", {
          name: "Премести Опаковане по-рано",
          exact: true,
        })
        .click();
      await editor
        .getByLabel("Продукт на линията", { exact: true })
        .fill("LED компоненти");
      await editor
        .getByLabel("Изображение на продукта", { exact: true })
        .selectOption("led-bulb");
      await choosePicture(page, 1, "Подготовка на платки");
      await expect(editor.locator('svg[data-layout="u-shaped"]')).toBeVisible();
      await expect(
        editor
          .getByTestId("machine-editor-row")
          .nth(4)
          .getByLabel("Име на машина 5", { exact: true }),
      ).toHaveValue("Опаковане");
      await editor
        .getByRole("button", { name: "Запази подредбата", exact: true })
        .click();
      await expect(editor.getByRole("status")).toContainText(
        "Подредбата е запазена",
      );
      await page.reload();
      await openSettings(page, "line");
      await expect(
        page
          .locator("#factory-layout")
          .getByRole("button", { name: "U-образна линия", exact: false }),
      ).toHaveAttribute("aria-pressed", "true");
      const toggle = page.getByRole("button", { name: "Отвори менюто" });
      if (await toggle.isVisible()) await toggle.click();
      await page.getByRole("button", { name: "Още", exact: true }).click();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Фабричен симулатор", exact: true })
        .click();
      const line = page.locator(".factory-viewport");
      await expect(line.locator('svg[data-layout="u-shaped"]')).toBeVisible();
      await expect(line.locator('[data-order="5"]')).toHaveAttribute(
        "data-machine-id",
        "packaging",
      );
      await expect(line).toHaveAttribute("class", /layout-u-shaped/);
      await page.getByRole("button", { name: "Старт", exact: true }).click();
      await page.getByRole("button", { name: "Пауза", exact: true }).click();
      await expect(
        page.getByText("БАЛАНСЪТ Е СПАЗЕН", { exact: true }),
      ).toBeVisible();
      await page
        .locator(".factory-panel")
        .screenshot({
          path: test.info().outputPath("custom-line.png"),
          animations: "disabled",
        });
      await page
        .getByRole("button", { name: /Настрой подредбата на линията/ })
        .click();
      await expect(page.locator("#factory-layout")).toBeFocused();
      page.once("dialog", (question) => question.accept());
      await page
        .locator("#factory-layout")
        .getByRole("button", { name: "Възстанови подредбата", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Права линия", exact: false }),
      ).toHaveAttribute("aria-pressed", "true");
      // Restoring brings back the line, not the factory's product.
      await expect(
        page.getByLabel("Продукт на линията", { exact: true }),
      ).toHaveValue("LED компоненти");
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        )
        .toBeLessThanOrEqual(1);
    });
  });
test("admin adds and removes stations and invalid edits cannot be saved (mocked Auth)", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await openSettings(page, "line");
  const editor = page.locator("#factory-layout");
  await editor
    .getByRole("button", { name: "Добави машина", exact: true })
    .click();
  await expect(editor.getByTestId("machine-editor-row")).toHaveCount(7);
  await editor.getByLabel("Име на машина 7", { exact: true }).fill("Контрол");
  await editor
    .getByRole("button", { name: "Вертикална линия", exact: false })
    .click();
  await editor
    .getByRole("button", { name: "Премахни Рязане", exact: true })
    .click();
  await expect(editor.getByTestId("machine-editor-row")).toHaveCount(6);
  await editor.getByLabel("Продукт на линията", { exact: true }).fill("");
  await editor
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await expect(editor.getByRole("alert")).toBeVisible();
  await editor
    .getByLabel("Продукт на линията", { exact: true })
    .fill("Компоненти");
  await editor
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await expect(editor.getByRole("status")).toContainText(
    "Подредбата е запазена",
  );
  await page.reload();
  await openSettings(page, "line");
  await expect(page.getByLabel("Име на машина 6", { exact: true })).toHaveValue(
    "Контрол",
  );
});
test("operator can inspect but cannot edit factory configuration (mocked Auth)", async ({
  page,
}) => {
  await mockOperator(page);
  await openSettings(page, "line");
  const editor = page.locator("#factory-layout");
  await expect(
    editor.getByRole("button", { name: "Запази подредбата", exact: true }),
  ).toHaveCount(0);
  await expect(
    editor.getByLabel("Име на машина 1", { exact: true }),
  ).toBeDisabled();
  await expect(
    editor.getByRole("button", { name: "U-образна линия", exact: false }),
  ).toBeDisabled();
  await expect(
    editor.getByLabel("Буфер след машина 1", { exact: true }),
  ).toBeDisabled();
});
test("LED factory supports drag ordering and an independent saved layout (mocked Auth)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await mockOperator(page, "administrator");
  await openSettings(page, "line");
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("lumos-led");
  const editor = page.locator("#factory-layout");
  await editor
    .getByRole("button", { name: "U-образна линия", exact: false })
    .click();
  await editor
    .getByLabel("Име на линията", { exact: true })
    .fill("Моята LED производствена линия");
  await editor
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await editor.screenshot({
    path: test.info().outputPath("layout-editor.png"),
    animations: "disabled",
  });
  await editor
    .getByRole("button", {
      name: "Премести Драйвер чрез плъзгане",
      exact: true,
    })
    .dragTo(editor.getByTestId("machine-editor-row").nth(3));
  await expect(
    editor.getByLabel("Име на машина 4", { exact: true }),
  ).toHaveValue("Драйвер");
  await editor
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("heavy-clay");
  await expect(
    page.getByRole("button", { name: "Права линия", exact: false }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("lumos-led");
  await expect(
    page.getByRole("button", { name: "U-образна линия", exact: false }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Име на машина 4", { exact: true })).toHaveValue(
    "Драйвер",
  );
});
