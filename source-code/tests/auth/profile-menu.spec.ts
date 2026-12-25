import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { companies, mockOperator } from "./fixtures";
test("signed-in account menu opens password settings and signs out (mocked Auth)", async ({
  page,
}) => {
  await mockOperator(page);
  const trigger = page.getByRole("button", {
    name: "Меню на профила",
    exact: true,
  });
  await trigger.click();
  await expect(page.getByRole("menu")).toContainText("Оператор");
  await page
    .getByRole("menuitem", { name: "Смяна на парола", exact: true })
    .click();
  await expect(page.locator("#password-settings")).toBeFocused();
  await trigger.click();
  await page.getByRole("menuitem", { name: "Изход", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Добре дошли отново.", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("sb-idlrxntzoposgxkbuknl-auth-token"),
    ),
  ).toBeNull();
});
test("a company factory with a different topology loads its own line (mocked Auth)", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  const profile = JSON.parse(
    readFileSync(
      new URL(
        "../../public/data/lumos-led/factory.lumos-led.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  profile.id = "workshop-test";
  profile.name = "Тестова фабрика";
  profile.product = "Тестови компоненти";
  profile.productVisual = "part";
  profile.baseline.factoryId = profile.id;
  profile.baseline.machines = profile.baseline.machines
    .slice(0, 3)
    .map((m: Record<string, unknown>, i: number) => ({
      ...m,
      name: `Етап ${i + 1}`,
      buffer: i === 2 ? 0 : 10,
      visual: "generic",
    }));
  for (const period of ["before", "after"]) {
    const oee = readFileSync(
      new URL(
        `../../public/data/lumos-led/LumosAuto_OEE_SYNTHETIC_${period}.csv`,
        import.meta.url,
      ),
      "utf8",
    ).replaceAll("lumos-led", "workshop-test");
    const downtime = readFileSync(
      new URL(
        `../../public/data/lumos-led/LumosAuto_Downtime_SYNTHETIC_${period}.csv`,
        import.meta.url,
      ),
      "utf8",
    ).replaceAll("lumos-led", "workshop-test");
    profile.datasets[period].oee = `/data/workshop-test/OEE_${period}.csv`;
    profile.datasets[period].downtime =
      `/data/workshop-test/Downtime_${period}.csv`;
    await page.route(`**/data/workshop-test/OEE_${period}.csv`, (route) =>
      route.fulfill({ status: 200, contentType: "text/csv", body: oee }),
    );
    await page.route(`**/data/workshop-test/Downtime_${period}.csv`, (route) =>
      route.fulfill({ status: 200, contentType: "text/csv", body: downtime }),
    );
  }
  const id = "00000000-0000-4000-a000-000000000077";
  await page.route("**/rest/v1/business_workspaces*", (route) =>
    companies(route, [{ id, profile, csv_files: {}, revision: 1 }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (route) =>
    route.fulfill({
      status: 200,
      json: [{ workspace_id: id, role: "administrator" }],
    }),
  );
  await page.reload();
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }),
  ).toHaveValue("workshop-test");
  await page.getByRole("button", { name: "Още", exact: true }).click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Фабричен симулатор", exact: true })
    .click();
  await expect(
    page.getByRole("group", {
      name: /Тестови компоненти: производствена линия с 3 етапа/,
    }),
  ).toBeVisible();
  await expect(page.locator(".factory-viewport")).not.toContainText(
    "Екструзия",
  );
});

test("an empty name is not saved over the real one", async ({ page }) => {
  await mockOperator(page);
  const changes: unknown[] = [];
  page.on("request", (r) => {
    if (r.method() === "PATCH" && r.url().includes("/profiles")) changes.push(r.postDataJSON());
  });
  await page.getByLabel("Име", { exact: true }).fill("   ");
  await page.getByRole("button", { name: "Запази профила", exact: true }).click();
  await expect(page.getByText("Въведете име.", { exact: true })).toBeVisible();
  expect(changes).toEqual([]);
  await expect(page.locator(".user-card")).toContainText("Test operator");
});
