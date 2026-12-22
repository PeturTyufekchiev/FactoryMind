import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";
const appModule = /\/(?:src\/main\.tsx|assets\/index-[^/]+\.js)(?:\?.*)?$/;
test("remembered palette colors the very first loader before React executes", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await page.getByRole("button", { name: /Рубин Дълбоко/ }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("factorymind.boot-palette.v1") ?? "{}",
          ).colors?.["--bg"],
      ),
    )
    .toBe("#1d0f12");
  await page.route(appModule, (route) => route.abort());
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".boot-loader")).toBeVisible();
  await expect(page.locator(".boot-loader")).toHaveCSS(
    "background-color",
    "rgb(29, 15, 18)",
  );
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(29, 15, 18)",
  );
});
test("session verification retains the remembered palette while profile loading is delayed", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await page.getByRole("button", { name: /Гора Изумруден/ }).click();
  await page.route("**/rest/v1/profiles*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1800));
    await route.fulfill({
      json: {
        id: "00000000-0000-4000-a000-000000000099",
        role: "administrator",
        display_name: "Test administrator",
      },
    });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-loading")).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("--bg", "#0c1c19");
  await expect(
    page.getByRole("heading", { name: "Смяна на парола", exact: true }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-design", "forest");
});
