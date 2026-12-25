import { test, expect, type Locator, type Page } from "@playwright/test";
import { mockOperator } from "./fixtures";

test.use({ viewport: { width: 1280, height: 900 } });
// Without a graphics card the app picks light motion by itself; the full motion is what is checked here.
const fullMotion = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("factorymind.lite-motion.v1", "off"));

/** The heights of `box`, frame by frame, from the press until it is still again. */
async function heights(page: Page, press: Locator, box: string) {
  await press.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const film = page.evaluate(
    (selector) =>
      new Promise<number[]>((done) => {
        const seen: number[] = [],
          start = performance.now();
        const frame = () => {
          const el = document.querySelector(selector);
          seen.push(el ? Math.round(el.getBoundingClientRect().height) : 0);
          if (performance.now() - start < 1300) requestAnimationFrame(frame);
          else done(seen);
        };
        frame();
      }),
    box,
  );
  await press.click();
  return film;
}
/** At least three frames on the way, and no step back. */
function moved(film: number[], opens: boolean) {
  const first = film[0],
    last = film.at(-1)!,
    between = film.filter((h) => h > Math.min(first, last) + 2 && h < Math.max(first, last) - 2);
  expect(new Set(between).size, film.join(" ")).toBeGreaterThan(2);
  if (opens) expect(last).toBeGreaterThan(first);
  else expect(last).toBeLessThan(first);
}

test("strips open and close on the way, not at once (mocked Auth)", async ({ page }) => {
  await fullMotion(page);
  await mockOperator(page, "editor");
  await page.evaluate(() => (location.hash = "overview"));
  const more = page.locator(".overview-more");
  for (const opens of [true, false]) {
    moved(await heights(page, more, ".overview-more + .unfold"), opens);
    await expect(more).toHaveAttribute("aria-expanded", String(opens));
  }
  await expect(page.locator(".overview-more + .unfold")).toHaveCount(0);

  await page.evaluate(() => (location.hash = "simulator"));
  const native = page.locator(".live-comparison-section > summary");
  for (const opens of [true, false])
    moved(await heights(page, native, ".live-comparison-section"), opens);
  await expect(page.locator(".live-comparison-section")).not.toHaveAttribute("open");
});

test("a second press on the way turns a strip around (mocked Auth)", async ({ page }) => {
  await fullMotion(page);
  await mockOperator(page, "editor");
  await page.evaluate(() => (location.hash = "overview"));
  const more = page.locator(".overview-more"),
    box = page.locator(".overview-more + .unfold");
  await more.evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => el.click(), 90);
  });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(box).toHaveCount(0);
  await more.evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => el.click(), 90);
    setTimeout(() => el.click(), 160);
  });
  await page.waitForTimeout(900);
  await expect(box).toBeVisible();
  // Nothing of the movement stays on the box.
  expect(await box.evaluate((el: HTMLElement) => [el.style.overflowY, el.style.display, el.getAnimations().length])).toEqual(["", "", 0]);

  await page.evaluate(() => (location.hash = "simulator"));
  const details = page.locator(".live-comparison-section");
  await details.locator("summary").evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => el.click(), 90);
  });
  await page.waitForTimeout(900);
  await expect(details).not.toHaveAttribute("open");
  await expect(details).not.toHaveAttribute("data-closing");
});

test("the profile menu springs out of the picture and goes back into it (mocked Auth)", async ({ page }) => {
  await fullMotion(page);
  await mockOperator(page);
  const trigger = page.getByRole("button", { name: "Меню на профила", exact: true }),
    menu = page.locator("#profile-quick-menu");
  const scales = (press: Locator) =>
    press.evaluate(
      (el: HTMLElement) =>
        new Promise<number[]>((done) => {
          const seen: number[] = [],
            start = performance.now();
          const frame = () => {
            const box = document.getElementById("profile-quick-menu");
            seen.push(box ? Number(getComputedStyle(box).scale) || 1 : 0);
            if (performance.now() - start < 900) requestAnimationFrame(frame);
            else done(seen);
          };
          el.click();
          frame();
        }),
    );
  const out = await scales(trigger);
  expect(Math.min(...out.filter(Boolean))).toBeLessThan(0.7);
  expect(Math.max(...out)).toBeGreaterThan(1.03); // a spring passes the end
  expect(out.at(-1)).toBe(1);
  await expect(menu.getByRole("menuitem").first()).toBeFocused();

  const back = await scales(trigger);
  expect(back.some((s) => s > 0.25 && s < 0.95)).toBe(true);
  expect(back.at(-1)).toBe(0);

  // Escape closes it the same way and gives the keyboard back.
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // Pressed again on the way back, it comes out again.
  await trigger.click();
  await trigger.evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => el.click(), 60);
  });
  await page.waitForTimeout(900);
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Настройки" }).click({ timeout: 2000 });
  await expect(menu).toHaveCount(0);
});

test("with reduced motion strips and menus are there at once (mocked Auth)", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockOperator(page, "editor");
  await page.evaluate(() => (location.hash = "overview"));
  const more = page.locator(".overview-more");
  expect(
    await more.evaluate(async (el: HTMLElement) => {
      el.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return document.querySelector(".overview-more + .unfold")!.getBoundingClientRect().height;
    }),
  ).toBeGreaterThan(600);
  await more.click();
  await expect(page.locator(".overview-more + .unfold")).toHaveCount(0);
  const trigger = page.getByRole("button", { name: "Меню на профила", exact: true });
  await trigger.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await trigger.click();
  await expect(page.getByRole("menu")).toHaveCount(0);
});
