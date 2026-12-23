import { expect, type Page, type Route } from "@playwright/test";
import { builtinFactories } from "../../src/domain/factories";
/** Workspace ids of the mocked company factories, by factory id. */
export const workspaceIds: Record<string, string> = Object.fromEntries(
  builtinFactories.map((f, i) => [
    f.id,
    `00000000-0000-4000-b000-00000000000${i + 1}`,
  ]),
);
/** The server's answer for the company list: only the rows and columns that were asked for. */
export function companies(route: Route, rows: Record<string, unknown>[]) {
  const request = route.request(),
    query = new URL(request.url()).searchParams,
    ids = query.get("id")?.replace(/^(eq|in)\./, "").replace(/[()"]/g, "").split(","),
    columns = query.get("select")!.split(",");
  const found = rows
    .filter((r) => !ids || ids.includes(String(r.id)))
    .map((r) => Object.fromEntries(columns.map((c) => [c, r[c]])));
  if (!request.headers().accept?.includes("pgrst.object"))
    return route.fulfill({ json: found });
  return found.length === 1
    ? route.fulfill({ json: found[0] })
    : route.fulfill({ status: 406, json: { code: "PGRST116", message: "Not one row" } });
}
const seedWorkspaces = () =>
  structuredClone(builtinFactories).map((profile) => ({
    id: workspaceIds[profile.id],
    profile,
    csv_files: {},
    revision: 1,
  }));
// Kept per page, so a save survives a reload and a change of account.
const saved = new WeakMap<Page, ReturnType<typeof seedWorkspaces>>();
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
  const workspaces = saved.get(page) ?? seedWorkspaces();
  saved.set(page, workspaces);
  // The leaked-password lookup is a real web service; here it reports no match.
  await page.route("https://api.pwnedpasswords.com/**", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  // All requests carrying the fake token are intercepted; they never reach a real Supabase server.
  await page.route(
    "https://idlrxntzoposgxkbuknl.supabase.co/**",
    async (route) => {
      if (route.request().url().includes("/rest/v1/rpc/my_business_access"))
        await route.fulfill({
          status: 200,
          json: workspaces.map((w) => ({ workspace_id: w.id, role })),
        });
      else if (route.request().url().includes("/rest/v1/rpc/save_business")) {
        // The same refusals as public.save_business in supabase/migrations.
        const body = route.request().postDataJSON();
        const target = workspaces.find((w) => w.id === body.p_workspace);
        if (role === "operator" || !target)
          await route.fulfill({
            status: 403,
            json: { code: "42501", message: "Business editor required" },
          });
        else if (body.p_revision !== target.revision)
          await route.fulfill({
            status: 409,
            json: { code: "40001", message: "Configuration changed" },
          });
        else {
          target.profile = body.p_profile;
          target.csv_files = body.p_csv_files ?? target.csv_files;
          await route.fulfill({ status: 200, json: ++target.revision });
        }
      } else if (route.request().url().includes("/rest/v1/business_workspaces"))
        await companies(route, workspaces);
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
  // An operator starts with the shift, not with the training.
  if (firstLogin && role !== "operator")
    await expect(
      page.getByRole("button", { name: "Пропусни засега", exact: true }),
    ).toBeVisible();
  else
    await expect(
      page.getByRole("heading", { name: "Смяна на парола", exact: true }),
    ).toBeVisible();
}

/** The settings open on the personal tab; the factory and its line are the next
 * two, and the ready colour themes are folded. In either language. */
export async function openSettings(page: Page, part: "factory" | "line" | "themes") {
  if (part === "themes")
    await page.getByRole("button", { name: /^(Цветова тема|Colour theme): / }).click();
  else
    await page.locator(".settings-tabs button").nth(part === "factory" ? 1 : 2).click();
}

/** Machine pictures are chosen only in the catalog, which closes by itself after the choice. */
export async function choosePicture(page: Page, machine: number, name: string) {
  await page
    .getByRole("button", { name: `Каталог за машина ${machine}`, exact: true })
    .click();
  const catalog = page.locator("dialog.machine-catalog");
  await catalog.getByLabel("Търсене в каталога").fill(name);
  await catalog.locator(".catalog-card", { hasText: name }).first().click();
  await expect(catalog).toHaveCount(0);
}
