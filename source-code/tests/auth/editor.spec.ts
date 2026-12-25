import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { companies, mockOperator, openSettings } from "./fixtures";
const seed = () =>
  JSON.parse(
    readFileSync(
      new URL(
        "../../public/data/lumos-led/factory.lumos-led.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("editor can save line configuration but cannot administer a business (mocked Auth/API)", async ({
  page,
}) => {
  await mockOperator(page, "editor");
  let profile = seed(),
    revision = 1;
  const id = "00000000-0000-4000-a000-000000000077";
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [{ id, profile, csv_files: {}, revision }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({ status: 200, json: [{ workspace_id: id, role: "editor" }] }),
  );
  await page.route("**/rest/v1/rpc/save_business", async (r) => {
    const input = r.request().postDataJSON();
    expect(input.p_workspace).toBe(id);
    expect(input.p_revision).toBe(revision);
    expect(input.p_csv_files).toBeUndefined();
    expect(input.p_profile.source).toEqual(profile.source);
    expect(input.p_profile.datasets).toEqual(profile.datasets);
    profile = input.p_profile;
    revision++;
    await r.fulfill({ status: 200, json: revision });
  });
  await page.reload();
  await expect(page.locator(".business-context")).toContainText("Редактор");
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }).locator("option"),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Нова фабрика", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("navigation").getByRole("button", { name: "Екип", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".team-circle")).toHaveCount(0);
  await expect(
    page.getByLabel("Зареди профил JSON", { exact: true }),
  ).toHaveCount(0);
  await openSettings(page, "line");
  const editor = page.locator("#factory-layout");
  await expect(
    editor.getByLabel("Име на машина 1", { exact: true }),
  ).toBeEnabled();
  await editor.getByRole("button", { name: /U-образна линия/ }).click();
  await editor
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await expect.poll(() => revision).toBe(2);
  await page.reload();
  await openSettings(page, "line");
  await expect(
    page.getByRole("button", { name: /U-образна линия/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Меню на профила", exact: true })
    .click();
  await expect(page.getByRole("menu")).toContainText("Редактор");
  await page.keyboard.press("Escape");
  await expect(
    page
      .getByRole("navigation")
      .getByRole("button", { name: "Финансов анализ", exact: true }),
  ).toHaveCount(0);
  await page.goto("/#finance");
  await expect(
    page.getByRole("heading", {
      name: "Страницата не е достъпна за тази роля",
    }),
  ).toBeVisible();
});
test("company admin has one firm and the team controls, without portfolio creation (mocked API)", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  const id = "00000000-0000-4000-a000-000000000078";
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [{ id, profile: seed(), csv_files: {}, revision: 1 }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({
      status: 200,
      json: [{ workspace_id: id, role: "administrator" }],
    }),
  );
  await page.route("**/rest/v1/rpc/can_create_business", (r) =>
    r.fulfill({ status: 200, json: false }),
  );
  await page.reload();
  await expect(page.locator(".business-context")).toContainText(
    "Администратор",
  );
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }).locator("option"),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Нова фабрика", exact: true }),
  ).toHaveCount(0);
  await page.goto("/#team");
  await page.getByRole("button", { name: "Добави член", exact: true }).click();
  await expect(page.getByLabel("Имейл на член", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Редактор", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Редактор", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
test("overview operator reads all three owned factories and cannot edit their lines (mocked API)", async ({
  page,
}) => {
  await mockOperator(page);
  const profiles = ["Първа фабрика", "Втора фабрика", "Трета фабрика"].map(
    (name, i) => ({
      ...seed(),
      id: `portfolio-factory-${i}`,
      name,
      sourceFactoryId: "lumos-led",
      baseline: { ...seed().baseline, factoryId: `portfolio-factory-${i}` },
    }),
  );
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, profiles.map((profile, i) => ({
        id: `workspace-${i}`,
        profile,
        csv_files: {},
        revision: 1,
      }))),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({
      status: 200,
      json: profiles.map((_, i) => ({
        workspace_id: `workspace-${i}`,
        role: "operator",
      })),
    }),
  );
  await page.reload();
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }).locator("option"),
  ).toHaveCount(3);
  await page
    .getByLabel("Избор на фабрика", { exact: true })
    .selectOption("portfolio-factory-2");
  await expect(page.locator(".business-context")).toContainText(
    "Трета фабрика",
  );
  await expect(
    page.getByRole("button", { name: "Запази подредбата", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel("Име на машина 1", { exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Обзор", exact: true })
    .click();
  const overview = page.getByRole("region", {
    name: "Общ преглед на нашите фабрики",
  });
  await expect(overview.locator(".portfolio-card")).toHaveCount(3);
  // Exactly one card is the open one, and it says so in words.
  await expect(overview.locator(".portfolio-card.selected")).toHaveCount(1);
  await expect(overview.locator(".portfolio-card", { hasText: "Отворена" })).toHaveCount(1);
  await overview.getByRole("button", { name: /Първа фабрика/ }).click();
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }),
  ).toHaveValue("portfolio-factory-0");
});
