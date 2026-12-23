import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";

test("closing „Още“ folds its pages away and keeps only the open one", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.goto("/#analytics");
  const nav = page.getByRole("navigation", { name: "Основна навигация" });
  const more = page.getByRole("button", { name: "Още", exact: true });
  const height = () => nav.locator(".nav-group").nth(1).evaluate((e) => e.getBoundingClientRect().height);
  await more.click();
  await expect(nav.getByRole("button", { name: "Методология" })).toBeVisible();
  await page.waitForTimeout(500);
  const open = await height();
  await more.click();
  await expect(nav.getByRole("button", { name: "Методология" })).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "Производствен анализ" })).toBeVisible();
  await expect.poll(height).toBeLessThan(open / 2);
});

test("role navigation shows an actionable scroll cue when sections do not fit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 680 });
  await mockOperator(page, "administrator");
  await page.goto("/#overview");
  await page.getByRole("button", { name: "Още", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "Основна навигация" });
  const down = page.getByRole("button", {
    name: "Превърти менюто надолу",
    exact: true,
  });
  await expect(down).toBeVisible();
  await down.click();
  await expect
    .poll(() => nav.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  const up = page.getByRole("button", {
    name: "Превърти менюто нагоре",
    exact: true,
  });
  await expect(up).toBeVisible();
  await up.click();
  await expect
    .poll(() => nav.evaluate((element) => element.scrollTop))
    .toBeLessThan(2);
  await expect(down).toBeVisible();
});
