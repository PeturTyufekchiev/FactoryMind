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

test("the top bar stays in sight while the page scrolls, and using it does not move the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 680 });
  await mockOperator(page, "administrator");
  await page.goto("/#overview");
  const profile = page.getByRole("button", { name: "Меню на профила" });
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo({ top: 300, behavior: "instant" });
        return scrollY;
      }),
    )
    .toBe(300);
  expect((await page.locator(".topbar").boundingBox())!.y).toBe(0);
  // By keyboard: Playwright's own click scrolls the page before it presses.
  await profile.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(profile).toBeFocused();
  // Long enough for a smooth scroll to have started.
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(300);
});

test("the top bar stays inside the screen, also beside the open menu", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.goto("/#analytics");
  await page.getByRole("button", { name: "Разгъни менюто" }).click();
  for (const width of [390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const name = document.querySelector(".breadcrumbs strong")!.getBoundingClientRect(),
            actions = document.querySelector(".topbar-actions")!.getBoundingClientRect();
          return actions.right <= innerWidth && actions.left - name.right >= 8;
        }),
      )
      .toBe(true);
  }
});

test("a closed menu on a phone cannot be reached, an open one can", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockOperator(page, "administrator");
  await page.goto("/#overview");
  const nav = page.getByRole("navigation", { name: "Основна навигация" });
  const open = page.getByRole("button", { name: "Отвори менюто", exact: true });
  await expect(open).toBeVisible();
  await expect(nav).toHaveCount(0);
  await open.click();
  await expect(nav.getByRole("button", { name: "Екип" })).toBeVisible();
  await page.getByRole("button", { name: "Затвори менюто", exact: true }).click({ position: { x: 370, y: 400 } });
  await expect(nav).toHaveCount(0);
});

test("a list has the height and the arrow of the app in every browser", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  const list = page.getByLabel("Език на интерфейса", { exact: true });
  for (const theme of ["Светла", "Тъмна"]) {
    await page.getByRole("button", { name: theme, exact: true }).click();
    await expect(list).toHaveCSS("appearance", "none");
    await expect(list).toHaveCSS("background-image", /linear-gradient/);
  }
});
