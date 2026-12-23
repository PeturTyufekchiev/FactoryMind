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
