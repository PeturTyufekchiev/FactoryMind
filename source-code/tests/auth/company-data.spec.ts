import { test, expect, type Page } from "@playwright/test";
import { companies, mockOperator } from "./fixtures";
import { clayFactory } from "../../src/domain/factories";
import { emptyShift, shiftsCsv } from "../../src/domain/manual-entry";

const id = (n: number) => `00000000-0000-4000-b000-0000000000a${n}`;
const oee = (date: string) => ({
  name: "смени.csv",
  text: shiftsCsv([{ ...emptyShift(), date, shift: "A" as const, plannedMinutes: 480, speed: 10, total: 4500, good: 4400, unplannedStopMinutes: 20 }]),
});
const empty = { oee: "/data/empty-oee.csv", downtime: "/data/empty-downtime.csv" };
const firm = (n: number, name: string, date: string) => ({
  id: id(n),
  profile: { ...clayFactory, id: `firm-${n}`, name, product: "Буркани", baseline: { ...clayFactory.baseline, factoryId: `firm-${n}` }, datasets: { before: { label: "Основен период", ...empty }, after: { label: "Сравнителен период", ...empty } } },
  csv_files: { beforeOee: oee(date), afterOee: oee("2026-12-20") } as Record<string, { name: string; text: string }>,
  revision: 1,
});
/** Two companies whose data answers only when `data.answer` lets it. */
async function open(page: Page, role: "operator" | "administrator", hash: string) {
  const rows = [firm(1, "Стъкло АД", "2026-12-10"), firm(2, "Тухли АД", "2026-12-11")];
  const data = { answer: Promise.resolve(200), asked: [] as string[], saved: [] as Record<string, any>[], seen: [] as string[] };
  await mockOperator(page, role);
  page.on("request", (r) => {
    if (r.url().includes("supabase.co")) data.seen.push(new URL(r.url()).pathname.split("/").pop()!);
  });
  await page.route("**/rest/v1/rpc/my_business_access*", (r) => r.fulfill({ json: rows.map((x) => ({ workspace_id: x.id, role })) }));
  await page.route("**/rest/v1/rpc/unread_maintenance_notices*", (r) => r.fulfill({ json: 2 }));
  await page.route("**/rest/v1/business_workspaces*", async (r) => {
    const query = new URL(r.request().url()).searchParams;
    if (!query.get("select")!.includes("csv_files")) return companies(r, rows);
    data.asked.push(query.get("id") ?? "every company");
    const status = await data.answer;
    return status === 200 ? companies(r, rows) : r.fulfill({ status, json: { message: "no" } });
  });
  await page.route("**/rest/v1/rpc/save_business*", (r) => {
    const body = r.request().postDataJSON();
    data.saved.push(body);
    const row = rows.find((x) => x.id === body.p_workspace)!;
    if (body.p_csv_files) row.csv_files = body.p_csv_files;
    return r.fulfill({ json: ++row.revision });
  });
  const start = async () => {
    await page.goto(hash);
    await page.reload();
  };
  return { rows, data, start };
}
const loading = "Проверяваме историческите данни…";

test("nothing can be entered before the saved shifts arrive, and saving keeps every one of them", async ({ page }) => {
  const { data, start } = await open(page, "administrator", "/#data");
  let arrive = (_: number) => {};
  data.answer = new Promise((resolve) => (arrive = resolve));
  await start();
  await expect(page.getByText(loading)).toBeVisible();
  await expect.poll(() => data.asked).toEqual([`eq.${id(1)}`]);
  const save = page.getByRole("button", { name: "Провери и добави смените" });
  await expect(save).toHaveCount(0);
  // Not loaded is not empty: no page may say that the company has no shifts.
  await page.goto("/#overview");
  await expect(page.getByText(loading)).toBeVisible();
  await expect(page.getByRole("button", { name: "Въведи първата смяна" })).toHaveCount(0);
  await page.goto("/#data");
  arrive(200);
  await page.getByLabel("Произведени общо · смяна 1").fill("4600");
  expect(data.saved).toEqual([]);
  await save.click();
  await expect(page.getByText("Добавени смени: 1.")).toBeVisible();
  const files = data.saved[0].p_csv_files;
  expect(files.beforeOee.text).toContain("12/10/2026");
  expect(files.beforeOee.text.trim().split("\r\n")).toHaveLength(3);
  expect(files.afterOee.text).toContain("12/20/2026");
});

for (const role of ["operator", "administrator"] as const)
  test(`data that does not load is an error with a second try, never an empty company (${role})`, async ({ page }) => {
    const { data, start } = await open(page, role, "/#data");
    data.answer = Promise.resolve(500);
    await start();
    await expect(page.getByText("Данните не се заредиха", { exact: true })).toBeVisible();
    await expect(page.getByLabel(/^Произведени/)).toHaveCount(0);
    data.answer = Promise.resolve(200);
    await page.getByRole("button", { name: "Опитай отново", exact: true }).click();
    await expect(page.getByLabel(/^Произведени/)).toBeVisible();
    expect(data.saved).toEqual([]);
  });

test("a list of companies that does not load never looks like having no company", async ({ page }) => {
  const { data, rows, start } = await open(page, "administrator", "/#overview");
  let down = true;
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    down ? r.fulfill({ status: 500, json: { code: "XX000", message: "no" } }) : r.fallback(),
  );
  await start();
  await expect(page.getByText("Облачните фабрики не се заредиха. Опитайте отново.")).toBeVisible();
  await expect(page.getByText("Профилът ви още няма достъп до фабрика.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Създай моята фирма" })).toHaveCount(0);
  down = false;
  await page.getByRole("button", { name: "Опитай отново", exact: true }).click();
  await expect(page.locator(".business-context")).toContainText(rows[0].profile.name);
  expect(data.seen).not.toContain("request_business_join");
});

test("a company that was lost while open leaves at once and says so", async ({ page }) => {
  const { rows, start } = await open(page, "administrator", `/#overview?workspace=${id(1)}`);
  await start();
  const context = page.locator(".business-context");
  await expect(context).toContainText("Стъкло АД");
  const back = () => page.evaluate(() => window.dispatchEvent(new Event("focus")));
  rows.splice(0, 1);
  await back();
  await expect(page.getByText("Вече нямате достъп до „Стъкло АД“. Обърнете се към администратора.")).toBeVisible();
  await expect(context).toContainText("Тухли АД");
  rows.splice(0, 1);
  await back();
  await expect(page.getByText("Вече нямате достъп до „Тухли АД“. Обърнете се към администратора.")).toBeVisible();
  await expect(context).toHaveCount(0);
});

test("only the open company's data is loaded, and a followed link does not undo a later choice", async ({ page }) => {
  const { data, start } = await open(page, "administrator", `/#analytics?workspace=${id(2)}`);
  await start();
  const choice = page.getByLabel("Избор на фабрика", { exact: true });
  await expect(choice).toHaveValue("firm-2");
  await expect(page.getByText(loading)).toHaveCount(0);
  expect(new Set(data.asked)).toEqual(new Set([`eq.${id(2)}`]));
  await choice.selectOption("firm-1");
  await expect.poll(() => data.asked.at(-1)).toBe(`eq.${id(1)}`);
  await expect(page.getByText(loading)).toHaveCount(0);
  await expect(choice).toHaveValue("firm-1");
  // Back to a company that is already here: no second download.
  const before = data.asked.length;
  await choice.selectOption("firm-2");
  await expect(page.getByText(loading)).toHaveCount(0);
  expect(data.asked).toHaveLength(before);
});

test("a tab left open asks five small questions a minute, and four of them only for new notices", async ({ page }) => {
  await page.clock.install();
  const { data, start } = await open(page, "administrator", "/#overview");
  await start();
  await expect(page.getByRole("button", { name: "Сервизни известия, 2 непрочетени" })).toBeVisible();
  await expect(page.getByText(loading)).toHaveCount(0);
  data.seen.length = 0;
  for (let i = 0; i < 12; i++) await page.clock.runFor(5000);
  await page.waitForTimeout(300);
  expect(data.seen.filter((x) => x !== "user").sort()).toEqual(["business_workspaces", ...Array(4).fill("maintenance_notifications")]);
});
