import { expect, test } from "@playwright/test";
import { mockOperator } from "./fixtures";
// From 2300 pixels up the whole page is enlarged, while the browser measures in screen pixels.
for (const [width, height] of [
  [1440, 900],
  [2560, 1440],
  [3840, 2160],
])
  test(`hints and effects stand by their button at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockOperator(page, "operator");
    // Without a graphics card the app keeps the particles out by itself.
    await page.evaluate(() => localStorage.setItem("factorymind.lite-motion.v1", "off"));
    await page.goto("/#training");
    await page.reload();
    const item = page.locator(".sidebar .nav-item").nth(2);
    const hint = page.getByRole("tooltip");
    /** The card's distance from the middle of the icon, in every frame while it unfolds. */
    const unfolding = () =>
      item.evaluate(async (icon) => {
        const middle = (el: Element) => {
          const box = el.getBoundingClientRect();
          return box.y + box.height / 2;
        };
        let far = 0;
        for (const end = performance.now() + 500; performance.now() < end; ) {
          const card = document.querySelector(".nav-hint");
          if (card) far = Math.max(far, Math.abs(middle(card) - middle(icon)));
          await new Promise(requestAnimationFrame);
        }
        return far;
      });
    // While the page is still arriving, anything that scrolls folds the hint away.
    await expect(async () => {
      await page.mouse.move(width / 2, height / 2);
      await expect(hint).toHaveCount(0);
      await item.hover();
      await expect(hint).toBeAttached({ timeout: 1500 });
      expect(await unfolding()).toBeLessThan(6);
      await expect(hint).toBeVisible({ timeout: 100 });
      const by = (await item.boundingBox())!,
        box = (await hint.boundingBox({ timeout: 500 }))!;
      expect(box.x - by.x - by.width).toBeLessThan(40);
    }).toPass({ timeout: 15000 });

    await page.getByRole("button", { name: "Започни обучението", exact: true }).click();
    const coach = page.getByRole("complementary", { name: "Водач за обучение" });
    for (let i = 0; i < 10; i++)
      await coach.getByRole("button", { name: "Следваща стъпка", exact: true }).click();
    await page.evaluate(() => {
      new MutationObserver((records) => {
        for (const added of records.flatMap((r) => [...r.addedNodes]))
          if (added instanceof HTMLElement && added.matches(".celebrate-particle")) {
            const box = added.getBoundingClientRect();
            document.body.dataset.burst ??= `${box.left} ${box.top}`;
          }
      }).observe(document.body, { childList: true });
    });
    const finish = coach.getByRole("button", { name: "Завърши", exact: true });
    const button = (await finish.boundingBox())!;
    await finish.click();
    const burst = () => page.evaluate(() => document.body.dataset.burst ?? "");
    await expect.poll(burst).not.toBe("");
    const [x, y] = (await burst()).split(" ").map(Number);
    expect(Math.abs(x - button.x - button.width / 2)).toBeLessThan(30);
    expect(Math.abs(y - button.y - button.height / 2)).toBeLessThan(30);
  });
