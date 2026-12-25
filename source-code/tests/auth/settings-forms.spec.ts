import { test, expect, type Page } from "@playwright/test";
import { companies, mockOperator, openSettings } from "./fixtures";
import { clayFactory } from "../../src/domain/factories";

const workspace = "00000000-0000-4000-b000-0000000000bb";
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
type Refusal = { status: number; json: { code?: string; message: string } };
/** One company whose server answers like the real functions: a saved text or baseline moves the revision. */
async function company(page: Page, role: "administrator" | "editor" = "administrator") {
  const row = {
    id: workspace,
    profile: {
      ...structuredClone(clayFactory),
      id: "firm-test",
      name: "Стъкло АД",
      product: "Буркани",
      about: { description: "", unit: "бр.", goal: "", quality: "", notes: "" },
    },
    csv_files: {} as Record<string, unknown>,
    revision: 1,
  };
  row.profile.baseline.factoryId = "firm-test";
  const server = {
    row,
    proposals: [] as { id: string; status: string; proposed: Record<string, unknown> }[],
    refuse: {} as Record<string, Refusal | undefined>,
  };
  const change = (more: Record<string, unknown>) => {
    row.profile = { ...row.profile, ...more };
    return ++row.revision;
  };
  await mockOperator(page, role);
  await page.route("**/rest/v1/rpc/my_business_access*", (r) =>
    r.fulfill({ json: [{ workspace_id: workspace, role }] }),
  );
  await page.route("**/rest/v1/business_workspaces*", (r) => companies(r, [row]));
  await page.route("**/rest/v1/factory_profile_proposals*", (r) =>
    r.fulfill({ json: server.proposals }),
  );
  await page.route(/\/rpc\/list_company_baseline/, (r) => r.fulfill({ json: [] }));
  const answer = (name: string, reply: (body: Record<string, never>) => unknown) =>
    page.route(`**/rest/v1/rpc/${name}`, (r) =>
      r.fulfill(server.refuse[name] ?? { json: reply(r.request().postDataJSON()) }),
    );
  await answer("submit_factory_profile", (b) => (change(b.p_details), "saved"));
  await answer("review_factory_profile", (b) => {
    const found = server.proposals.find((p) => p.id === b.p_proposal)!;
    found.status = b.p_approve ? "approved" : "declined";
    if (b.p_approve) change(found.proposed);
    return null;
  });
  await answer("set_company_baseline", (b) => change({ baseline: b.p_baseline }));
  await answer("save_business", (b) => change(b.p_profile));
  await answer("add_business_member", () => "added");
  await page.reload();
  await expect(page.locator(".business-context")).toContainText("Стъкло АД");
  return server;
}
const line = (page: Page) => page.getByLabel("Име на линията", { exact: true }).last();
const goal = (page: Page) => page.getByLabel(/Какво искаме да подобрим/);

test("saving the factory's description says so and leaves an unsaved line alone", async ({ page }) => {
  const server = await company(page);
  await openSettings(page, "line");
  await page.getByLabel("Име на машина 1", { exact: true }).fill("Незаписана машина");
  await page.getByLabel("Планирано време", { exact: true }).fill("333");
  await openSettings(page, "factory");
  await goal(page).fill("По-малко престои");
  await press(page, "Запази профила на фабриката");
  await expect(page.getByText("Профилът на фабриката е запазен.")).toBeVisible();
  expect(server.row.profile.about.goal).toBe("По-малко престои");
  await expect(goal(page)).toHaveValue("По-малко престои");
  await openSettings(page, "line");
  await expect(page.getByLabel("Име на машина 1", { exact: true })).toHaveValue("Незаписана машина");
  await expect(page.getByLabel("Планирано време", { exact: true })).toHaveValue("333");
  // The saved line name comes in, since nobody typed over it here.
  await openSettings(page, "factory");
  await page.locator("#factory-about").getByLabel(/Име на линията/).fill("Нова линия");
  await press(page, "Запази профила на фабриката");
  await openSettings(page, "line");
  await expect(line(page)).toHaveValue("Нова линия");
  await press(page, "Запази подредбата");
  await expect(page.getByText(/^Подредбата е запазена/)).toBeVisible();
  expect(server.row.profile.baseline.machines[0].name).toBe("Незаписана машина");
  expect(server.row.profile.about.goal).toBe("По-малко престои");
});

test("an approved proposal reaches the form, so the next save does not undo it", async ({ page }) => {
  const server = await company(page);
  const { name, product, sector, lineName, about } = server.row.profile;
  server.proposals.push({
    id: "00000000-0000-4000-d000-000000000001",
    status: "pending",
    proposed: { name, product: "Стъклени буркани", sector, lineName, about },
  });
  // The page asked for the proposals before this one was there.
  await page.reload();
  await openSettings(page, "factory");
  await expect(page.getByText(/^Няма предложения\./)).toHaveCount(0);
  await press(page, "Обнови предложенията");
  await goal(page).fill("Моята цел");
  // What waits is open, and shows only what is different from now.
  const waiting = page.locator(".factory-about-proposals details");
  await expect(waiting.locator("dt")).toHaveText(["Основен продукт"]);
  await expect(waiting.locator("del")).toHaveText("Буркани");
  // Two fields in a row, as wide as each other: the page about FactoryMind has cards of its own.
  const fields = page.locator("#factory-about .about-grid").first().locator("input");
  const boxes = await fields.evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((b) => [Math.round(b.top), Math.round(b.width)]));
  expect(boxes[0][0]).toBe(boxes[1][0]);
  expect(boxes[2][0]).toBeGreaterThan(boxes[1][0]);
  expect(new Set(boxes.map((b) => b[1])).size).toBe(1);
  await page.locator("#factory-about").getByRole("button", { name: "Одобри", exact: true }).click();
  await expect(page.locator("#factory-about").getByLabel(/Основен продукт/)).toHaveValue("Стъклени буркани");
  await expect(goal(page)).toHaveValue("Моята цел");
  await expect(page.getByText(/Одобрено/)).toBeVisible();
  await press(page, "Запази профила на фабриката");
  await expect.poll(() => server.row.profile.about.goal).toBe("Моята цел");
  expect(server.row.profile.product).toBe("Стъклени буркани");
});

test("saving the baseline says so and leaves an unsaved line alone", async ({ page }) => {
  const server = await company(page);
  await openSettings(page, "line");
  await page.getByLabel("Име на машина 1", { exact: true }).fill("Незаписана машина");
  await page.getByLabel("Планирано време", { exact: true }).fill("333");
  await press(page, "Запази базата");
  await expect(page.getByText("Базата на фирмата е запазена.")).toBeVisible();
  expect(server.row.profile.baseline.durationMinutes).toBe(333);
  await expect(page.getByLabel("Планирано време", { exact: true })).toHaveValue("333");
});

test("restoring the line drops what was typed over it", async ({ page }) => {
  const server = await company(page);
  await openSettings(page, "line");
  const first = page.getByLabel("Име на машина 1", { exact: true });
  const original = await first.inputValue();
  await first.fill("Друга");
  page.on("dialog", (d) => d.accept());
  await press(page, "Възстанови подредбата");
  await expect(page.getByText("Възстановена е първоначалната подредба.")).toBeVisible();
  await expect(first).toHaveValue(original);
  // A refusal keeps the typed name.
  await first.fill("Трета");
  server.refuse.save_business = { status: 400, json: { message: "Invalid factory profile" } };
  await press(page, "Възстанови подредбата");
  await expect(page.locator("#factory-layout").getByRole("alert")).toContainText("не са приети");
  await expect(first).toHaveValue("Трета");
});

test("a refused save speaks in plain words", async ({ page }) => {
  const server = await company(page);
  await openSettings(page, "factory");
  server.refuse.submit_factory_profile = {
    status: 409,
    json: { code: "40001", message: "Profile changed. Reload before submitting." },
  };
  await goal(page).fill("Цел");
  await press(page, "Запази профила на фабриката");
  await expect(page.locator("#factory-about .note.error")).toContainText("Натиснете бутона още веднъж");
  await expect(goal(page)).toHaveValue("Цел");
  await page.goto("/#team");
  await press(page, "Добави член");
  server.refuse.add_business_member = { status: 400, json: { message: "Invalid email or role" } };
  await page.getByLabel("Имейл на член", { exact: true }).fill("someone@example.invalid");
  await page.getByRole("dialog").getByRole("button", { name: "Добави", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Проверете имейла и ролята.");
});

test("going back in the new factory wizard keeps the machines that were named", async ({ page }) => {
  await company(page);
  let created: { p_profile: typeof clayFactory } | undefined;
  await page.route("**/rest/v1/rpc/create_business", (r) => {
    created = r.request().postDataJSON();
    return r.fulfill({ json: "00000000-0000-4000-b000-0000000000cc" });
  });
  await press(page, "Нова фабрика");
  const wizard = page.getByRole("dialog");
  const next = () => wizard.getByRole("button", { name: "Продължи", exact: true }).click();
  await next();
  await wizard.getByLabel("Име на новата фабрика").fill("Мебели");
  await wizard.getByLabel("Продукт на новата фабрика").fill("Столове");
  await next();
  await wizard.getByLabel("Номинална скорост · смяна 1").fill("10");
  await wizard.getByLabel("Произведени общо · смяна 1").fill("3000");
  await next();
  await wizard.getByLabel("Име на станция 1").fill("Рязане на дърво");
  await wizard.getByLabel("Капацитет на станция 1").fill("25");
  await wizard.getByRole("button", { name: /U-образна линия/ }).click();
  await wizard.getByRole("button", { name: "Назад", exact: true }).click();
  await wizard.getByLabel("Произведени общо · смяна 1").fill("3100");
  await next();
  await expect(wizard.getByLabel("Име на станция 1")).toHaveValue("Рязане на дърво");
  await expect(wizard.getByLabel("Капацитет на станция 1")).toHaveValue("25");
  await next();
  await wizard.getByRole("checkbox").check();
  await wizard.getByRole("button", { name: "Създай фабриката", exact: true }).click();
  await expect.poll(() => created?.p_profile.layout).toBe("u-shaped");
  expect(created!.p_profile.baseline.machines[0].name).toBe("Рязане на дърво");
  // "Restore the line" goes back to the line this factory started with.
  expect(created!.p_profile.initialLayout?.machines[0].name).toBe("Рязане на дърво");
});

test("the charts explain themselves in English too", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.evaluate(() => localStorage.setItem("factorymind.language", "en"));
  await page.goto("/#analytics");
  await page.reload();
  await expect(page.locator(".recharts-wrapper")).toHaveCount(3);
  for (const chart of await page.locator(".recharts-wrapper").all()) {
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const tip = chart.locator(".recharts-tooltip-wrapper");
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText(/%|units/);
    expect(await tip.innerText()).not.toMatch(/[А-Яа-я]/);
  }
});

test("the places on the downtime chart are translated too", async ({ page }) => {
  await mockOperator(page, "administrator");
  const chart = page.locator(".pareto-chart-scroll");
  await page.goto("/#diagnostics");
  const places = await chart.locator("text title").allTextContents();
  await page.evaluate(() => localStorage.setItem("factorymind.language", "en"));
  await page.reload();
  await expect(chart.locator("text title").first()).toBeAttached();
  const english = await chart.locator("text title").allTextContents();
  expect(english).toHaveLength(places.length);
  expect(places.join()).toMatch(/Опаковане|Неизвестно местоположение/);
  expect(english.join()).not.toMatch(/Опаковане|Неизвестно местоположение/);
});

test("a proposal sent while the administrator works is there when settings open", async ({ page }) => {
  await mockOperator(page, "administrator");
  const waiting: object[] = [];
  await page.route(/\/rpc\/list_company_baseline_history/, (r) => r.fulfill({ json: [] }));
  await page.route(/\/rpc\/list_company_baseline_proposals/, (r) => r.fulfill({ json: waiting }));
  await page.goto("/#overview");
  await expect(page.locator(".business-context")).toBeVisible();
  await page.waitForLoadState("networkidle");
  waiting.push({
    id: "00000000-0000-4000-f000-000000000001",
    original: clayFactory.baseline,
    proposed: { ...clayFactory.baseline, scrapRate: 0.09 },
    note: "Повече брак от вчера",
    author_name: "Иван Редакторов",
    created_at: "2026-12-25T00:00:00Z",
  });
  await page.goto("/#settings");
  await page.locator("#main-content").getByRole("button", { name: "Линия", exact: true }).click();
  await expect(page.locator(".baseline-item")).toContainText("Иван Редакторов");
});

test("a baseline history that does not load says so, and the second try brings it", async ({ page }) => {
  await mockOperator(page, "administrator");
  let down = true;
  await page.route(/\/rpc\/list_company_baseline_history/, (r) => r.fulfill({ json: [] }));
  await page.route(/\/rpc\/list_company_baseline_proposals/, (r) =>
    down
      ? r.fulfill({ status: 500, json: { code: "XX000", message: "no" } })
      : r.fulfill({
          json: [
            {
              id: "00000000-0000-4000-f000-000000000001",
              original: clayFactory.baseline,
              proposed: { ...clayFactory.baseline, scrapRate: 0.09 },
              note: "",
              author_name: "Иван Редакторов",
              created_at: "2026-12-25T00:00:00Z",
            },
          ],
        }),
  );
  await page.goto("/#settings");
  await page.locator("#main-content").getByRole("button", { name: "Линия", exact: true }).click();
  const told = page.getByText("Историята и предложенията за базата не се заредиха.");
  await expect(told).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "Опитай отново" }).click();
  await expect(page.locator(".baseline-item")).toContainText("Иван Редакторов");
  await expect(told).toHaveCount(0);
});

test("an editor sees their own baseline proposal waiting, and then the answer", async ({ page }) => {
  await company(page, "editor");
  const mine: Record<string, unknown>[] = [];
  await page.route("**/rest/v1/company_baseline_proposals*", (r) => r.fulfill({ json: mine }));
  await page.route("**/rest/v1/rpc/submit_company_baseline", (r) => {
    const { p_baseline } = r.request().postDataJSON();
    mine.unshift({ id: "b-1", status: "pending", original: clayFactory.baseline, proposed: p_baseline, created_at: "2026-12-25T08:00:00Z" });
    return r.fulfill({ status: 204, body: "" });
  });
  await openSettings(page, "line");
  const list = page.locator(".panel", { hasText: "Моите предложения за базата" });
  await expect(list).toHaveCount(0);
  await page.getByLabel("Планирано време", { exact: true }).fill("333");
  await press(page, "Изпрати предложение");
  await expect(list.locator(".baseline-item")).toContainText("Чака одобрение");
  await expect(list).toContainText("333");
  mine[0].status = "declined";
  await page.goto("/#overview");
  await expect(page.locator(".settings-tabs")).toHaveCount(0);
  await page.goto("/#settings");
  await openSettings(page, "line");
  await expect(list.locator(".baseline-item")).toContainText("Отказано");
});

test("an older database without the editor's list costs nothing but the list", async ({ page }) => {
  await company(page, "editor");
  await page.route("**/rest/v1/company_baseline_proposals*", (r) =>
    r.fulfill({ status: 403, json: { code: "42501", message: "permission denied for table company_baseline_proposals" } }),
  );
  await page.route("**/rest/v1/rpc/my_proposal_answers", (r) =>
    r.fulfill({ status: 404, json: { code: "PGRST202", message: "Could not find the function" } }),
  );
  await page.reload();
  await openSettings(page, "line");
  await expect(page.getByRole("button", { name: "Изпрати предложение" })).toBeVisible();
  await expect(page.getByText("не се заредиха")).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("an administrator stops the Monday letter, and a refused choice goes back", async ({ page }) => {
  await company(page);
  const saved: unknown[] = [];
  let on = true, refuse = false;
  await page.route("**/rest/v1/profiles*", async (r) => {
    if (r.request().method() === "PATCH") {
      if (refuse) return r.fulfill({ status: 500, json: { message: "refused" } });
      const body = r.request().postDataJSON();
      saved.push(body);
      on = body.weekly_email;
      return r.fulfill({ status: 204, body: "" });
    }
    if (r.request().url().includes("weekly_email")) return r.fulfill({ json: { weekly_email: on } });
    return r.fallback();
  });
  await page.goto("/#settings");
  const letter = page.getByRole("switch", { name: "Седмично писмо" });
  await expect(letter).toBeChecked();
  await letter.click();
  await expect(letter).not.toBeChecked();
  await expect.poll(() => saved).toEqual([{ weekly_email: false }]);
  await page.reload();
  await expect(letter).not.toBeChecked();
  refuse = true;
  await letter.click();
  await expect(page.getByText("Изборът не се запази. Опитайте отново.")).toBeVisible();
  await expect(letter).not.toBeChecked();
});

test("an editor is not offered the administrators' letter", async ({ page }) => {
  await company(page, "editor");
  await page.route("**/rest/v1/profiles*", (r) =>
    r.request().url().includes("weekly_email") ? r.fulfill({ json: { weekly_email: true } }) : r.fallback(),
  );
  await page.goto("/#settings");
  await expect(page.locator("#profile-settings")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Седмично писмо" })).toHaveCount(0);
});
