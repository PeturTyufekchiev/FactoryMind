import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";
test.use({
  viewport: { width: 1280, height: 800 },
  video: { mode: "on", size: { width: 1280, height: 800 } },
});
test("premium navigation, dialog, focus return and login motion (mocked Auth)", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Обзор", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Поглед върху производството.",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Нова фабрика", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)).catch(
      () => undefined,
    ),
  );
  await dialog.screenshot({
    path: test.info().outputPath("premium-setup.png"),
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Нова фабрика", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Меню на профила", exact: true })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("menuitem", { name: "Изход", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Добре дошли отново.", exact: true }),
  ).toBeVisible();
  await page.locator(".login-form>div").evaluate((el) =>
    Promise.all(
      el
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ).catch(() => undefined),
  );
  await page.screenshot({
    path: test.info().outputPath("premium-login.png"),
    animations: "disabled",
    fullPage: true,
  });
});
