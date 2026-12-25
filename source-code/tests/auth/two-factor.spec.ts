import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";

test("two-factor state that did not load can be asked for again", async ({ page }) => {
  await mockOperator(page, "administrator");
  let broken = true;
  await page.route("**/auth/v1/user*", (r) =>
    broken && r.request().method() === "GET"
      ? r.fulfill({ status: 400, json: { message: "boom" } })
      : r.fallback(),
  );
  await page.reload();
  const card = page.locator(".two-factor");
  await expect(card.getByRole("alert")).toContainText("не се зареди");
  // Nothing here may read as "off".
  await expect(card.getByText("Изключен", { exact: true })).toHaveCount(0);
  broken = false;
  await card.getByRole("button", { name: "Провери пак" }).click();
  await expect(card.getByText("Изключен", { exact: true })).toBeVisible();
  await expect(card.getByRole("alert")).toHaveCount(0);
});

test("a wrong first code is said, and leaving the set-up takes the error away", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.route("**/auth/v1/factors**", (r) => {
    const url = r.request().url();
    if (url.includes("/challenge"))
      return r.fulfill({ json: { id: "c1", type: "totp", expires_at: 9999999999 } });
    if (url.includes("/verify"))
      return r.fulfill({ status: 422, json: { code: "mfa_verification_failed", message: "no" } });
    return r.fulfill({
      json: {
        id: "f1",
        type: "totp",
        totp: { qr_code: "<svg xmlns='http://www.w3.org/2000/svg'/>", secret: "ABCD", uri: "otpauth://x" },
      },
    });
  });
  const card = page.locator(".two-factor");
  await card.getByRole("button", { name: "Включи двуфакторен вход" }).click();
  await card.getByLabel("Код от 6 цифри").fill("123456");
  await card.getByRole("button", { name: "Потвърди и включи" }).click();
  await expect(card.getByRole("alert")).toContainText("Кодът не е верен");
  await card.getByRole("button", { name: "Отказ" }).click();
  await expect(card.getByRole("button", { name: "Включи двуфакторен вход" })).toBeVisible();
  await expect(card.getByRole("alert")).toHaveCount(0);
});
