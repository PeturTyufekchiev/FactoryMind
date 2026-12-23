import { test, expect, type Page } from "@playwright/test";
import { LEGAL_PAGES } from "../../src/domain/terms";
async function form(page: Page) {
  await page.route("https://api.pwnedpasswords.com/**", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Създай акаунт", exact: true })
    .click();
  await page.getByLabel("Име", { exact: true }).fill("Test registration");
  await page.getByLabel("Име на фирмата", { exact: true }).fill("Тест ООД");
  await page.getByLabel("Имейл", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("Test-only-passw0rd!");
  if (LEGAL_PAGES) await page.getByRole("checkbox", { name: /^Приемам/ }).check();
}
test("email quota shows the real window without a fabricated countdown", async ({
  page,
}) => {
  await page.route("**/auth/v1/signup**", (r) =>
    r.fulfill({
      status: 429,
      json: {
        code: "over_email_send_rate_limit",
        msg: "email rate limit exceeded",
      },
    }),
  );
  await form(page);
  await page
    .getByRole("button", { name: "Създай профил", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("лимитът за изпращане");
  await expect(page.locator(".signup-rate-limit")).toContainText(
    "Опитайте отново по-късно.",
  );
  await expect(page.getByTestId("signup-cooldown")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Създай профил", exact: true }),
  ).toBeEnabled();
  await page.screenshot({
    path: test.info().outputPath("signup-limit.png"),
    fullPage: true,
    animations: "disabled",
  });
});
test("server retry-after displays a countdown and prevents repeated signup requests", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/auth/v1/signup**", (r) => {
    attempts++;
    return r.fulfill({
      status: 429,
      headers: {
        "retry-after": "90",
        "access-control-expose-headers": "retry-after",
      },
      json: {
        code: "over_email_send_rate_limit",
        msg: "email rate limit exceeded",
      },
    });
  });
  await form(page);
  await page
    .getByRole("button", { name: "Създай профил", exact: true })
    .click();
  await expect(page.getByTestId("signup-cooldown")).toContainText(/1:[23]\d/);
  await expect(
    page.getByRole("button", {
      name: "Изчакайте посоченото време",
      exact: true,
    }),
  ).toBeDisabled();
  expect(attempts).toBe(1);
  await page.getByRole("button", { name: "Вход", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Влез в FactoryMind", exact: true }),
  ).toBeEnabled();
});
