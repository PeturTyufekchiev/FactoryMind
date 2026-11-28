import { expect, type Page } from "@playwright/test";
export async function mockOperator(
  page: Page,
  role: "operator" | "editor" | "administrator" = "operator",
  id = "00000000-0000-4000-a000-000000000099",
  autoAcknowledge = true,
  firstLogin = false,
) {
  if (autoAcknowledge)
    await page.addLocatorHandler(
      page.getByRole("button", {
        name: /^(Разбрах, използвам базови машини|I understand, use generic machines)$/,
      }),
      async (locator) => {
        await locator.click();
      },
    );
  const email = "test@example.invalid";
  const user = {
    id,
    email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { provider: "email" },
    user_metadata: firstLogin ? {} : { factorymind_onboarding_v1: "skipped" },
    created_at: new Date().toISOString(),
  };
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const jwt = [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: id,
        aud: "authenticated",
        role: "authenticated",
        exp: expiry,
        iat: expiry - 3600,
      }),
    ).toString("base64url"),
    "test-only-signature",
  ].join(".");
  await page.addInitScript(
    ({ user, jwt, expiry }) => {
      localStorage.setItem(
        "sb-idlrxntzoposgxkbuknl-auth-token",
        JSON.stringify({
          access_token: jwt,
          refresh_token: "test-only-refresh-token",
          expires_at: expiry,
          expires_in: 3600,
          token_type: "bearer",
          user,
        }),
      );
    },
    { user, jwt, expiry },
  );
  // All requests carrying the fake token are intercepted; they never reach a real Supabase server.
  await page.route(
    "https://idlrxntzoposgxkbuknl.supabase.co/**",
    async (route) => {
      if (route.request().url().includes("/rest/v1/rpc/my_business_access"))
        await route.fulfill({ status: 200, json: [] });
      else if (
        route.request().url().includes("/rest/v1/rpc/can_create_business")
      )
        await route.fulfill({ status: 200, json: role === "administrator" });
      else if (
        route.request().url().includes("/rest/v1/rpc/list_business_members")
      )
        await route.fulfill({ status: 200, json: [] });
      else if (route.request().url().includes("/rest/v1/machine_manuals"))
        await route.fulfill({ status: 200, json: [] });
      else if (route.request().url().includes("/rest/v1/business_branding"))
        await route.fulfill({ status: 200, json: null });
      else if (
        route.request().url().includes("/rest/v1/business_workspaces") ||
        route.request().url().includes("/rest/v1/business_members") ||
        route.request().url().includes("/rest/v1/business_invites")
      )
        await route.fulfill({ status: 200, json: [] });
      else if (route.request().url().includes("/rest/v1/profiles"))
        await route.fulfill({
          status: 200,
          json: {
            id,
            role,
            display_name:
              role === "administrator"
                ? "Test administrator"
                : role === "editor"
                  ? "Test editor"
                  : "Test operator",
          },
        });
      else if (route.request().url().includes("/auth/v1/logout"))
        await route.fulfill({ status: 204, body: "" });
      else if (route.request().url().includes("/auth/v1/token")) {
        if (route.request().postDataJSON().password !== "oldpass")
          await route.fulfill({
            status: 400,
            json: {
              error_code: "invalid_credentials",
              msg: "Invalid credentials",
            },
          });
        else
          await route.fulfill({
            status: 200,
            json: {
              access_token: jwt,
              refresh_token: "test-only-refresh-token",
              expires_at: expiry,
              expires_in: 3600,
              token_type: "bearer",
              user,
            },
          });
      } else if (
        route.request().method() === "PUT" &&
        route.request().url().includes("/auth/v1/user")
      )
        await route.fulfill({ status: 200, json: user });
      else if (route.request().url().includes("/auth/v1/user"))
        await route.fulfill({ status: 200, json: user });
      else
        await route.fulfill({
          status: 400,
          json: { error: "Unexpected mocked request" },
        });
    },
  );
  const returning = page.url().startsWith("http");
  await page.goto("/#settings");
  if (returning) await page.reload();
  if (firstLogin)
    await expect(
      page.getByRole("button", { name: "Пропусни засега", exact: true }),
    ).toBeVisible();
  else
    await expect(
      page.getByRole("heading", { name: "Смяна на парола", exact: true }),
    ).toBeVisible();
}
