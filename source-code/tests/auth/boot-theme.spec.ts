import { test, expect } from "@playwright/test";
import { mockOperator, openSettings } from "./fixtures";
const appModule = /\/(?:src\/main\.tsx|assets\/index-[^/]+\.js)(?:\?.*)?$/;
test("remembered palette colors the very first loader before React executes", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await openSettings(page, "themes");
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
  await openSettings(page, "themes");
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
test("whoever has not chosen a look gets Onyx, and opening Settings is not a choice", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await openSettings(page, "themes");
  const root = page.locator("html");
  await expect(
    page.getByRole("button", { name: /Оникс Графитено/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(root).toHaveAttribute("data-design", "onyx");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveCSS("--bg", "#1f1f21");
  const saved = () =>
    page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith("factorymind.design.")),
    );
  expect(await saved()).toEqual([]);
  // Nothing remembered: the first loader after signing in is Onyx too.
  await page.addInitScript(() =>
    localStorage.removeItem("factorymind.boot-palette.v1"),
  );
  await page.route(appModule, (route) => route.abort());
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".boot-loader")).toHaveCSS(
    "background-color",
    "rgb(31, 31, 33)",
  );
  await page.unroute(appModule);
  await page.reload();
  await openSettings(page, "themes");
  await page.getByRole("button", { name: /Команден център Ментов/ }).click();
  await expect(root).toHaveAttribute("data-design", "command");
  await page.reload();
  await expect(root).toHaveAttribute("data-design", "command");
  expect(await saved()).toHaveLength(1);
});
