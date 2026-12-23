import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";
for (const mobile of [false, true])
  test(`command centre ${mobile ? "mobile" : "desktop"} layout and light theme`, async ({
    page,
  }) => {
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
    );
    await mockOperator(page, "administrator");
    await page.goto("/#overview");
    await expect(
      page.getByRole("heading", {
        name: "Обзор.",
        exact: true,
      }),
    ).toBeVisible();
    // One answer first: how efficient, where it loses most, what to do.
    const answer = page.getByRole("region", { name: "Къде губите" });
    await expect(answer.getByRole("heading")).toBeVisible();
    await expect(answer.getByRole("button")).toBeVisible();
    await expect(page.locator(".kpi")).toHaveCount(0);
    await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
    await expect(page.locator(".kpi")).toHaveCount(4);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBeLessThanOrEqual(1);
    await page.screenshot({
      path: test
        .info()
        .outputPath(`design-${mobile ? "mobile" : "desktop"}.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "Светла тема", exact: true })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.screenshot({
      path: test
        .info()
        .outputPath(`design-light-${mobile ? "mobile" : "desktop"}.png`),
      fullPage: true,
      animations: "disabled",
    });
  });
test("changing the palette only recolours: nothing moves or resizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await mockOperator(page, "administrator");
  const choices = page.locator(".appearance-choice");
  await expect(choices).toHaveCount(16);
  const moved = await page.evaluate(() => {
    const root = document.documentElement;
    const layout = () =>
      [...document.querySelectorAll(".main-content .panel, .panel > *")]
        .map((e) => `${(e as HTMLElement).offsetTop}/${e.clientWidth}/${e.clientHeight}`)
        .join();
    const designs = [...document.querySelectorAll(".appearance-choice i")].map(
      (i) => (i as HTMLElement).dataset.style!,
    );
    // The default look writes its colours on the page itself, over every palette.
    root.removeAttribute("style");
    root.dataset.design = "command";
    const base = layout();
    return designs.filter((design) => {
      root.dataset.design = design;
      return layout() !== base;
    });
  });
  expect(moved).toEqual([]);
});
