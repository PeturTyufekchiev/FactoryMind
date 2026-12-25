import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { companies } from "./fixtures";

const userId = "00000000-0000-4000-a000-000000000099";
const companyId = "00000000-0000-4000-a000-000000000030";
const profile = JSON.parse(
  readFileSync(
    new URL("../../public/data/lumos-led/factory.lumos-led.json", import.meta.url),
    "utf8",
  ),
);

function session(aal: "aal1" | "aal2", twoFactor: boolean) {
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const part = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub: userId, role: "authenticated", exp: expires_at, aal, amr: [] };
  return {
    access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.c2ln`,
    refresh_token: "test-only-refresh-token",
    expires_at,
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: userId,
      email: "test@example.invalid",
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: { factorymind_onboarding_v1: "skipped" },
      created_at: new Date().toISOString(),
      factors: twoFactor
        ? [{ id: "factor-1", factor_type: "totp", status: "verified" }]
        : [],
    },
  };
}

// Answers like the server: company data only for a confirmed session.
async function open(page: Page, twoFactor: boolean) {
  const start = session("aal1", twoFactor);
  const early: string[] = [];
  let confirmed = !twoFactor;
  await page.addInitScript(
    (value) =>
      localStorage.setItem("sb-idlrxntzoposgxkbuknl-auth-token", value),
    JSON.stringify(start),
  );
  await page.route("https://idlrxntzoposgxkbuknl.supabase.co/**", (route) => {
    const url = route.request().url();
    const reply = (json: unknown) => route.fulfill({ status: 200, json });
    if (url.includes("/auth/v1/user")) return reply(start.user);
    if (url.includes("/challenge"))
      return reply({ id: "challenge-1", type: "totp", expires_at: start.expires_at });
    if (url.includes("/verify")) {
      confirmed = true;
      return reply(session("aal2", true));
    }
    if (/\/(profiles|business_workspaces|my_business_access)/.test(url) && !confirmed)
      early.push(url);
    if (url.includes("/rest/v1/profiles"))
      return reply({ id: userId, role: "operator", display_name: "Test" });
    if (url.includes("/rest/v1/business_workspaces"))
      return companies(route, confirmed ? [{ id: companyId, profile, csv_files: {}, revision: 1 }] : []);
    if (url.includes("/rpc/my_business_access"))
      return reply(confirmed ? [{ workspace_id: companyId, role: "operator" }] : []);
    if (/\/rpc\/(am_platform_owner|can_create_business)/.test(url)) return reply(false);
    return reply(url.includes("business_branding") ? null : []);
  });
  await page.goto("/");
  return early;
}

test("company data loads only after the two-factor code (mocked API)", async ({
  page,
}) => {
  const early = await open(page, true);
  await expect(page.getByRole("heading", { name: "Код за вход" })).toBeVisible();
  expect(early).toEqual([]);
  await page.getByLabel("Код от 6 цифри").fill("123456");
  await page.getByRole("button", { name: "Потвърди" }).click();
  await expect(page.locator(".app-shell")).toBeVisible();
  await expect(page.getByLabel("Избор на фабрика", { exact: true })).toHaveValue("lumos-led");
  expect(early).toEqual([]);
});

test("a profile without two-factor sign-in opens its company directly (mocked API)", async ({
  page,
}) => {
  await open(page, false);
  await expect(page.getByLabel("Избор на фабрика", { exact: true })).toHaveValue("lumos-led");
});

test("someone with two-factor sign-in changes the password without losing the confirmed session (mocked API)", async ({
  page,
}) => {
  await open(page, true);
  await page.getByLabel("Код от 6 цифри").fill("123456");
  await page.getByRole("button", { name: "Потвърди" }).click();
  await expect(page.locator(".app-shell")).toBeVisible();
  await page.route("https://api.pwnedpasswords.com/**", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  await page.route("**/auth/v1/token*", (route) =>
    route.request().postDataJSON().password === "Old-password-1"
      ? route.fulfill({ json: session("aal1", true) })
      : route.fulfill({ status: 400, json: { code: "invalid_credentials", message: "Invalid" } }),
  );
  // Like the server: with two-factor sign-in on, only a confirmed session changes the password.
  let changed = false;
  await page.route("**/auth/v1/user", (route) => {
    if (route.request().method() !== "PUT")
      return route.fulfill({ json: session("aal2", true).user });
    const claims = JSON.parse(
      Buffer.from(route.request().headers().authorization.split(".")[1], "base64url").toString(),
    );
    if (claims.aal !== "aal2")
      return route.fulfill({
        status: 401,
        json: { code: "insufficient_aal", message: "AAL2 session is required" },
      });
    changed = true;
    return route.fulfill({ json: session("aal2", true).user });
  });
  await page.goto("/#settings");
  const form = page.locator("#password-settings");
  await form.getByLabel("Нова парола", { exact: true }).fill("New-password-42!");
  await form.getByLabel("Потвърдете новата парола").fill("New-password-42!");
  await form.getByLabel("Текуща парола").fill("not-this-one");
  await form.getByRole("button", { name: "Смени паролата" }).click();
  await expect(form.getByRole("alert")).toContainText("Текущата парола е неправилна");
  expect(changed).toBe(false);
  await form.getByLabel("Текуща парола").fill("Old-password-1");
  await form.getByRole("button", { name: "Смени паролата" }).click();
  await expect(form.getByRole("status")).toContainText("Паролата е сменена успешно");
  expect(changed).toBe(true);
});

test("a forgotten password can be replaced by someone with two-factor sign-in: code first, then the password (mocked API)", async ({
  page,
}) => {
  await open(page, true);
  await expect(page.getByRole("heading", { name: "Код за вход" })).toBeVisible();
  await page.route("https://api.pwnedpasswords.com/**", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  let changed = false;
  await page.route("**/auth/v1/user", (route) => {
    if (route.request().method() !== "PUT")
      return route.fulfill({ json: session("aal1", true).user });
    const claims = JSON.parse(
      Buffer.from(route.request().headers().authorization.split(".")[1], "base64url").toString(),
    );
    // Like the server: only a session confirmed with the code may set a password.
    if (claims.aal !== "aal2")
      return route.fulfill({
        status: 401,
        json: { code: "insufficient_aal", message: "AAL2 session is required" },
      });
    changed = true;
    return route.fulfill({ json: session("aal2", true).user });
  });
  // The link in the letter.
  const link = session("aal1", true);
  await page.goto("about:blank");
  await page.goto(
    `/#access_token=${link.access_token}&refresh_token=${link.refresh_token}&expires_in=3600&expires_at=${link.expires_at}&token_type=bearer&type=recovery`,
  );
  await page.getByLabel("Код от 6 цифри").fill("123456");
  await page.getByRole("button", { name: "Потвърди" }).click();
  await expect(page.getByRole("heading", { name: "Изберете нова парола" })).toBeVisible();
  await page.getByLabel("Нова парола", { exact: true }).fill("New-password-42!");
  await page.getByLabel("Повторете новата парола").fill("New-password-42!");
  await page.getByRole("button", { name: "Запази новата парола" }).click();
  await expect(page.locator(".app-shell")).toBeVisible();
  expect(changed).toBe(true);
});
