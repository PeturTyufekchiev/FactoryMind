import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";

test("role navigation shows an actionable scroll cue when sections do not fit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 680 });
  await mockOperator(page, "administrator");
  await page.goto("/#overview");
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
