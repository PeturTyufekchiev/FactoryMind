import { test, expect, type Page } from "@playwright/test";
import { companies, mockOperator } from "./fixtures";
import { clayFactory } from "../../src/domain/factories";

const workspace = "00000000-0000-4000-b000-0000000000aa";
/** A company fresh from registration: its own profile and no shifts yet. */
async function newCompany(page: Page) {
  const empty = { oee: "/data/empty-oee.csv", downtime: "/data/empty-downtime.csv" };
  const row = {
    id: workspace,
    profile: {
      ...clayFactory,
      id: "firm-test",
      name: "Стъкло АД",
      product: "Буркани",
      baseline: { ...clayFactory.baseline, factoryId: "firm-test" },
      datasets: {
        before: { label: "Основен период", ...empty },
        after: { label: "Сравнителен период", ...empty },
      },
    },
    csv_files: {} as Record<string, { name: string; text: string }>,
    revision: 1,
  };
  await mockOperator(page, "administrator");
  await page.route("**/rest/v1/rpc/my_business_access*", (route) =>
    route.fulfill({ json: [{ workspace_id: workspace, role: "administrator" }] }),
  );
  await page.route("**/rest/v1/business_workspaces*", (route) =>
    companies(route, [row]),
  );
  await page.route("**/rest/v1/rpc/save_business*", (route) => {
    row.csv_files = route.request().postDataJSON().p_csv_files;
    row.revision++;
    return route.fulfill({ json: row.revision });
  });
  await page.goto("/#overview");
  await page.reload();
  return row;
}
const oee = (row: Awaited<ReturnType<typeof newCompany>>, slot = "beforeOee") =>
  row.csv_files[slot]?.text.trim().split("\r\n").slice(1) ?? [];

test("a new company goes from the overview to a saved shift by keyboard, and the next one needs only the pieces", async ({
  page,
}) => {
  const row = await newCompany(page);
  await page.getByRole("button", { name: "Въведи първата смяна" }).click();
  const speed = page.getByLabel("Номинална скорост · смяна 1");
  await expect(speed).toBeInViewport();
  await speed.fill("400");
  await speed.press("Enter");
  await expect(page.getByLabel("Произведени общо · смяна 1")).toBeFocused();
  await page.keyboard.type("172800");

  // Leaving the page and even reloading keeps what was typed.
  await page.goto("/#analytics");
  await page.reload();
  await page.goto("/#data");
  await expect(page.getByLabel("Произведени общо · смяна 1")).toHaveValue("172800");
  const save = page.getByRole("button", { name: "Провери и добави смените" });
  await save.click();
  await expect(page.getByText("Добавени смени: 1.")).toBeVisible();
  expect(oee(row)).toHaveLength(1);

  await expect(speed).toHaveValue("400");
  await page.reload();
  await expect(speed).toHaveValue("400");
  // After days off a shift starts from any page: one button, today's date, the cursor in the missing number, save in sight.
  const day = (back: number, locale: string) =>
    new Date(Date.now() - back * 864e5).toLocaleDateString(locale);
  const saved = row.csv_files.beforeOee;
  saved.text = saved.text.replace(/^\d+\/\d+\/\d{4}/m, day(3, "en-US"));
  expect(saved.text).toContain(day(3, "en-US"));
  await page.goto("/#analytics");
  await page.reload();
  await page.getByRole("button", { name: "Добави смяна", exact: true }).click();
  await expect(page.getByLabel("Произведени общо · смяна 1")).toBeFocused();
  await expect(page.getByLabel("Дата · смяна 1")).toHaveValue(day(0, "sv"));
  await page.keyboard.type("170000");
  await expect(save).toBeInViewport();
  await save.click();
  await expect(page.getByText("Добавени смени: 1.")).toBeVisible();
  expect(oee(row)).toHaveLength(2);
});

test("a table copied from Excel is read on paste, and a comparison shift is added alone", async ({
  page,
}) => {
  const row = await newCompany(page);
  await page.goto("/#data");
  await page.getByRole("button", { name: /Постави редове от Excel/ }).click();
  await page.getByLabel("Редове от Excel").evaluate((box) => {
    const data = new DataTransfer();
    data.setData(
      "text",
      "Произведени\tДата\tСкорост\tПланирано време\n172800\t10.12.2026 г.\t400\t480\n165000\t11.12.2026 г.\t400\t480\n",
    );
    box.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByText("Добавени смени: 2.")).toBeVisible();
  await page.getByRole("button", { name: "Провери и добави смените" }).click();
  await expect.poll(() => oee(row).length).toBe(2);

  await page.getByRole("tab", { name: /Период за сравнение/ }).click();
  await page.getByLabel("Номинална скорост · смяна 1").fill("420");
  await page.getByLabel("Произведени общо · смяна 1").fill("180000");
  await page.getByRole("button", { name: "Провери и добави смените" }).click();
  await expect.poll(() => oee(row, "afterOee").length).toBe(1);
  expect(oee(row)).toHaveLength(2);
});

test("the new factory wizard asks before it throws typed data away", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.getByRole("button", { name: "Нова фабрика", exact: true }).click();
  const wizard = page.getByRole("dialog");
  await wizard.getByRole("button", { name: "Продължи", exact: true }).click();
  await wizard.getByLabel("Име на новата фабрика", { exact: true }).fill("Моята фабрика");
  page.once("dialog", (question) => question.dismiss());
  await page.mouse.click(5, 5);
  await expect(wizard.getByLabel("Име на новата фабрика", { exact: true })).toHaveValue(
    "Моята фабрика",
  );
  page.once("dialog", (question) => question.accept());
  await page.keyboard.press("Escape");
  await expect(wizard).not.toBeVisible();
});

test("signing up starts as a new company, so nobody is left waiting for an invitation by accident", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Създай акаунт", exact: true }).click();
  await expect(page.getByLabel("Фирмен достъп")).toHaveValue("owner");
  await expect(page.getByLabel("Име на фирмата", { exact: true })).toBeVisible();
});

test("shifts typed while the company waits for approval are ready to add after it", async ({
  page,
}) => {
  const row = await newCompany(page);
  let state: "none" | "pending" | "approved" = "none";
  let sent: { product: string; lineName: string } | undefined;
  await page.route("**/rest/v1/rpc/my_business_access*", (route) =>
    route.fulfill({
      json:
        state === "approved"
          ? [{ workspace_id: workspace, role: "administrator" }]
          : [],
    }),
  );
  await page.route("**/rest/v1/business_workspaces*", (route) =>
    companies(route, state === "approved" ? [row] : []),
  );
  await page.route("**/rest/v1/rpc/am_platform_owner*", (route) =>
    route.fulfill({ json: false }),
  );
  await page.route("**/rest/v1/rpc/my_workspace_application*", (route) =>
    route.fulfill({
      json:
        state === "pending"
          ? [
              {
                workspace_id: workspace,
                name: "Стъкло АД",
                status: "pending",
                note: null,
                submitted_at: new Date().toISOString(),
              },
            ]
          : [],
    }),
  );
  await page.route("**/rest/v1/rpc/create_owned_workspace*", (route) => {
    sent = route.request().postDataJSON().p_profile;
    state = "pending";
    return route.fulfill({ json: workspace });
  });
  await page.reload();
  await page.getByLabel("Име на фирмата").fill("Стъкло АД");
  await page.getByLabel("Основен продукт").fill("Буркани");
  await page.getByRole("button", { name: "Създай моята фирма" }).click();
  await expect(page.getByText("Фирмата ви чака одобрение")).toBeVisible();
  expect(sent).toMatchObject({ product: "Буркани", sector: "Производство", lineName: "Линия · Буркани" });

  const made = page.getByLabel("Произведени общо · смяна 1");
  await page.getByLabel("Номинална скорост · смяна 1").fill("400");
  await made.fill("172800");
  // Coming back to the tab looks for the approval and leaves the form alone.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Още чака одобрение.")).toBeVisible();
  await expect(made).toBeFocused();
  await page.reload();
  await expect(made).toHaveValue("172800");

  state = "approved";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByLabel("Избор на фабрика", { exact: true })).toBeVisible();
  await page.goto("/#overview");
  await expect(page.getByText("Смените, които въведохте, ви чакат.")).toBeVisible();
  await page.getByRole("button", { name: "Към смените" }).click();
  await expect(made).toHaveValue("172800");
  await page.getByRole("button", { name: "Провери и добави смените" }).click();
  await expect(page.getByText("Добавени смени: 1.")).toBeVisible();
  expect(oee(row)).toHaveLength(1);
});
