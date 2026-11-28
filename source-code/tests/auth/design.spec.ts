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
        name: "Поглед върху производството.",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.locator(".hero-process")).toContainText("Heavy Clay");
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
