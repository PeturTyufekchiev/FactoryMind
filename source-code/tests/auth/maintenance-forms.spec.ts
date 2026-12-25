import { test, expect, type Page } from "@playwright/test";
import { mockMaintenance } from "./maintenance-fixture";
test.use({ timezoneId: "Europe/Sofia" });
type Store = Awaited<ReturnType<typeof mockMaintenance>>;
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const section = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true }).click();
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();
const refresh = (page: Page) => press(page, "Обнови");
/** The technical data of a machine is folded in parts. */
const part = (page: Page, name: string) =>
  page.locator(".fold-toggle").filter({ has: page.getByText(name, { exact: true }) });
const archivedId = "00000000-0000-4000-c000-000000000000";
/** A machine that is no longer in the line; its id puts it before the working one. */
const archive = ({ tables }: Store, data: Record<string, unknown> = {}) =>
  tables.asset_passports.unshift({
    ...tables.asset_passports[0],
    id: archivedId,
    machine_id: "old-machine",
    name: "Стара машина",
    active: false,
    data,
  });
function addJob(
  { tables, workspace, assetId }: Store,
  number: number,
  more: Record<string, unknown> = {},
) {
  const id = crypto.randomUUID();
  tables.work_orders.push({
    id,
    number,
    workspace_id: workspace,
    asset_id: assetId,
    incident_id: null,
    type: "repair",
    title: `Ремонт ${number}`,
    description: "",
    assignee_id: null,
    due_at: null,
    start_at: null,
    priority: "medium",
    status: "planned",
    notes: "",
    recurrence_days: null,
    created_at: "2026-12-01T08:00:00Z",
    completed_at: null,
    labor_hours: null,
    duration_hours: null,
    final_cause: null,
    solution: null,
    ...more,
  });
  return id;
}
const addPart = (
  { tables, workspace }: Store,
  name: string,
  more: Record<string, unknown> = {},
) => {
  const id = crypto.randomUUID();
  tables.spare_parts.push({
    id,
    workspace_id: workspace,
    name,
    catalogue: name,
    manufacturer: "",
    category: "",
    compatible_assets: [],
    quantity: 10,
    minimum: 1,
    supplier: "",
    contact: "",
    lead_days: null,
    location: "",
    ...more,
  });
  return id;
};
/** The next answer of the server is this refusal. */
const refuse = (page: Page, rpc: string, message: string) =>
  page.route(
    `**/rpc/${rpc}`,
    (route) => route.fulfill({ status: 400, json: { message } }),
    { times: 1 },
  );
/** What the page sends with the next call. */
const sent = async (page: Page, rpc: string, act: () => Promise<void>) => {
  const request = page.waitForRequest(`**/rpc/${rpc}`);
  await act();
  return (await request).postDataJSON();
};

test.describe("one task does not take from another", () => {
  test("hours, cause and the technician's confirmation stay with their repair", async ({
    page,
  }) => {
    const store = await mockMaintenance(page);
    addJob(store, 1);
    addJob(store, 2);
    await refresh(page);
    await section(page, "Сервизни задачи");
    await press(page, "#1 · Ремонт 1");
    await field(page, "Отработени часове труд").fill("7");
    await field(page, "Окончателна причина").fill("Счупен зъб");
    const confirmed = page.getByRole("checkbox", {
      name: /отговорен квалифициран техник/,
    });
    await confirmed.check();
    await press(page, "#2 · Ремонт 2");
    await expect(field(page, "Отработени часове труд")).toHaveValue("");
    await expect(field(page, "Окончателна причина")).toHaveValue("");
    await expect(confirmed).not.toBeChecked();
  });
  test("a code for the knowledge base stays with its repair", async ({ page }) => {
    const store = await mockMaintenance(page);
    const done = { status: "completed", final_cause: "Износване", solution: "Смяна" };
    addJob(store, 1, done);
    addJob(store, 2, done);
    await refresh(page);
    await section(page, "Сервизни задачи");
    await press(page, "#1 · Ремонт 1");
    await page.getByText("Добави решението в базата знания").click();
    await field(page, "Код за базата знания").fill("E-1");
    await press(page, "#2 · Ремонт 2");
    await expect(field(page, "Код за базата знания")).toHaveValue("");
  });
  test("a breakdown left without a task is not tied to the next one opened", async ({
    page,
  }) => {
    const store = await mockMaintenance(page);
    store.tables.asset_incidents.push({
      id: crypto.randomUUID(),
      asset_id: store.assetId,
      code: "E1",
      description: "Шум",
      symptoms: "",
      severity: "high",
      occurred_at: "2026-12-20T08:00:00Z",
      notes: "",
    });
    addJob(store, 1);
    await refresh(page);
    await section(page, "Аварии и диагностика");
    await press(page, "Създай сервизна задача от аварията");
    await press(page, "#1 · Ремонт 1");
    const body = await sent(page, "save_work_order", () =>
      press(page, "Запази сервизната задача"),
    );
    expect(body.p_data.incident_id).toBeNull();
  });
  test("the machine and the kind of a saved task are not offered for change, the server keeps them", async ({
    page,
  }) => {
    const store = await mockMaintenance(page);
    archive(store);
    addJob(store, 1);
    await refresh(page);
    await section(page, "Сервизни задачи");
    // A new task goes to a machine that works.
    await expect(field(page, "Машина за сервиз")).toHaveValue(store.assetId);
    await expect(field(page, "Машина за сервиз").locator("option")).toHaveCount(2);
    await press(page, "#1 · Ремонт 1");
    await expect(field(page, "Машина за сервиз").locator("option")).toHaveText(["Тестова машина"]);
    await expect(field(page, "Вид дейност").locator("option")).toHaveText(["Аварийна"]);
  });
});

test("a machine out of the line has no dates in the calendar and takes no new breakdown", async ({
  page,
}) => {
  const store = await mockMaintenance(page);
  archive(store, { nextService: "2026-12-10", warrantyEnd: "2026-12-11" });
  store.tables.asset_passports[1].data = { nextService: "2026-12-12" };
  await refresh(page);
  await section(page, "Календар");
  await field(page, "Дата на календара").fill("2026-12-01");
  await expect(page.locator(".am-calendar")).toContainText("Профилактика · Тестова машина");
  await expect(page.locator(".am-calendar")).not.toContainText("Стара машина");
  await section(page, "Аварии и диагностика");
  await field(page, "Избрана сервизна машина").selectOption(archivedId);
  await expect(page.getByRole("button", { name: "Регистрирай авария" })).toHaveCount(0);
});

test("a service that was due yesterday is late right after midnight", async ({ page }) => {
  const store = await mockMaintenance(page);
  // 22:30 UTC last night: already today in Bulgaria.
  const today = new Date().toISOString().slice(0, 10),
    midnight = Date.parse(today);
  store.tables.asset_passports[0].data = {
    nextService: new Date(midnight - 86_400_000).toISOString().slice(0, 10),
  };
  await page.clock.setFixedTime(midnight - 90 * 60_000);
  await refresh(page);
  // In the passport, and on top as what waits.
  await expect(page.locator(".service-status")).toContainText("Просрочена въведена профилактика");
  await expect(page.getByText("Просрочена въведена профилактика")).toHaveCount(2);
});

test("a finished service is not late because of the old date", async ({ page }) => {
  const store = await mockMaintenance(page);
  store.tables.asset_passports[0].data = {
    nextService: "2026-12-01",
    lastServiceDate: new Date().toISOString().slice(0, 10),
    serviceDays: 90,
  };
  await refresh(page);
  await expect(page.getByText("Календарният срок не е достигнат")).toBeVisible();
  await expect(page.getByText("Просрочена въведена профилактика")).toHaveCount(0);
});

test("the days for a warning can be typed and shortened", async ({ page }) => {
  await mockMaintenance(page);
  const days = field(page, "Предупреждения за профилактика дни");
  await part(page, "Профилактика").click();
  await days.focus();
  await days.evaluate((e: HTMLInputElement) => e.setSelectionRange(e.value.length, e.value.length));
  // "30,14,7,1" -> "30,14"
  for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
  await expect(days).toHaveValue("30,14");
  await page.keyboard.type(", 3");
  await expect(days).toHaveValue("30,14, 3");
  const save = () => press(page, "Запази");
  const body = await sent(page, "save_asset_passport", save);
  expect(body.p_data.warningDays).toEqual([30, 14, 3]);
  await expect(page.getByText("Записът е запазен.")).toBeVisible();
  await days.fill("30, скоро");
  await save();
  await expect(page.getByText("Дните за предупреждение", { exact: false })).toBeVisible();
});

test("a wrong number in a folded part opens it and says what is wrong", async ({ page }) => {
  const { calls } = await mockMaintenance(page);
  const service = part(page, "Профилактика"),
    days = field(page, "Сервизен интервал дни");
  const says = () => days.evaluate((e: HTMLInputElement) => e.validationMessage);
  await service.click();
  await days.fill("-5");
  await service.click();
  await expect(days).toBeHidden();
  await press(page, "Запази");
  await expect(service).toHaveAttribute("aria-expanded", "true");
  await expect(days).toBeFocused();
  expect(await says()).toBe("Най-малко 0.");
  expect(calls).not.toContain("save_asset_passport");
  await days.fill("90");
  expect(await says()).toBe("");
  const body = await sent(page, "save_asset_passport", () => press(page, "Запази"));
  expect(body.p_data).toMatchObject({ serviceDays: 90 });
});

test("a wrong field low in a closed part is in sight once the part is open", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("factorymind.lite-motion.v1", "off"));
  await page.setViewportSize({ width: 390, height: 844 });
  await mockMaintenance(page);
  const service = part(page, "Профилактика"),
    hours = field(page, "Сервизен интервал часове");
  await service.click();
  await hours.fill("-1");
  await service.click();
  await expect(hours).toBeHidden();
  await press(page, "Запази");
  await expect(hours).toBeFocused();
  await expect(hours).toBeInViewport({ ratio: 1 });
});

test("the passport tells the last repair, not the last service, and a year without a thousands sign", async ({ page }) => {
  const store = await mockMaintenance(page, "operator");
  store.tables.asset_passports[0].data = { year: 2022, hours: 12500, serial: "SN-9" };
  addJob(store, 1, { status: "completed", completed_at: "2026-12-10T08:00:00Z", final_cause: "Износен лагер", solution: "Сменен лагер" });
  addJob(store, 2, { status: "completed", completed_at: "2026-12-20T08:00:00Z", type: "preventive" });
  await page.evaluate(() => localStorage.setItem("factorymind.language", "en"));
  await page.reload();
  const passport = page.locator("#asset-passport");
  await expect(passport.locator("dl > div", { hasText: "Last repair" })).toContainText("10 Dec 2026");
  await expect(passport.locator("dl > div", { hasText: "Operating hours" })).toContainText("12,500");
  await expect(page.locator(".passport-values")).toContainText("2022");
  // What a technician typed stays as typed, also when it is one of the examples.
  await expect(page.getByText("Износен лагер → Сменен лагер")).toBeVisible();
});

test("the code on the passport keeps its place while it is made", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockMaintenance(page);
  const top = () => page.locator(".am-form").first().evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY));
  const code = page.getByRole("img", { name: /^QR паспорт/ });
  await expect(code).toBeVisible();
  const ready = await top();
  await code.evaluate((e) => e.replaceWith(document.createElement("span")));
  expect(await top()).toBe(ready);
});

test("a pressed machine brings its passport into sight on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const store = await mockMaintenance(page);
  for (const n of [1, 2, 3, 4, 5])
    store.tables.asset_passports.push({ ...store.tables.asset_passports[0], id: `00000000-0000-4000-d000-00000000000${n}`, machine_id: `m${n}`, name: `Машина ${n}`, data: {} });
  await refresh(page);
  await page.getByRole("button", { name: /^Машина 1/ }).click();
  await expect(page.getByRole("heading", { name: "Паспорт · Машина 1" })).toBeInViewport();
});

test("measurements and purchase requests are named in words", async ({ page }) => {
  const store = await mockMaintenance(page);
  const part = addPart(store, "Лагер");
  store.tables.asset_passports[0].data = { temperatureLimit: 50 };
  store.tables.asset_observations.push({
    id: crypto.randomUUID(),
    asset_id: store.assetId,
    measured_at: new Date(Date.now() - 3_600_000).toISOString(),
    metric: "temperature",
    value: 61,
    unit: "°C",
    source: "Термометър",
  });
  store.tables.purchase_requests.push({
    id: crypto.randomUUID(),
    part_id: part,
    quantity: 3,
    expected_at: null,
    status: "ordered",
    note: "",
    created_at: "2026-12-01T08:00:00Z",
  });
  await refresh(page);
  await expect(page.locator(".service-status")).toContainText("Температура: въведеният праг е достигнат");
  await expect(page.getByText(/Температура: въведеният праг е достигнат/)).toHaveCount(2);
  await section(page, "Състояние");
  await expect(page.getByRole("cell", { name: "Температура", exact: true })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("temperature");
  await section(page, "Склад");
  await expect(page.locator(".am-record small")).toHaveText("Няма дата · Поръчана от служител");
});

test("a refusal of the server is said in plain Bulgarian", async ({ page }) => {
  const store = await mockMaintenance(page);
  const part = addPart(store, "Лагер");
  addJob(store, 1);
  await refresh(page);
  await section(page, "Сервизни задачи");
  await press(page, "#1 · Ремонт 1");
  await field(page, "Част за ремонта").selectOption(part);
  await field(page, "Количество за резервиране").fill("99");
  await refuse(page, "reserve_job_part", "Insufficient stock");
  await press(page, "Резервирай / освободи");
  await expect(page.getByText("Insufficient stock")).toHaveCount(0);
  await expect(page.getByText("Няма толкова свободна наличност", { exact: false })).toBeVisible();
  await section(page, "Склад");
  await field(page, "Наименование на частта").fill("Лагер");
  await field(page, "Каталожен номер").fill("Лагер");
  await field(page, "Минимална наличност").fill("1");
  await refuse(
    page,
    "save_spare_part",
    'duplicate key value violates unique constraint "spare_parts_workspace_id_catalogue_key"',
  );
  await press(page, "Запази резервната част");
  await expect(page.getByText("Вече има част с този каталожен номер.")).toBeVisible();
  // Nothing chosen: said here, not by the database.
  await field(page, "Количество на движението").fill("1");
  await field(page, "Основание за движението").fill("Проба");
  await press(page, "Запиши складовото движение");
  await expect(page.getByText("Изберете част.", { exact: true })).toBeVisible();
});

test("a request and a breakdown are sent once, and the next starts empty", async ({
  page,
}) => {
  const store = await mockMaintenance(page);
  const part = addPart(store, "Лагер");
  let requests = 0;
  await page.route("**/rpc/request_spare_purchase", (route) => {
    requests++;
    return route.fulfill({ json: crypto.randomUUID() });
  });
  await refresh(page);
  await section(page, "Склад");
  await field(page, "Част за поръчка").selectOption(part);
  await field(page, "Заявено количество").fill("4");
  await press(page, "Създай заявка без покупка");
  await expect(page.getByText("Записът е запазен.")).toBeVisible();
  await expect(field(page, "Заявено количество")).toHaveValue("");
  await press(page, "Създай заявка без покупка");
  await page.waitForTimeout(300);
  expect(requests).toBe(1);
  await section(page, "Аварии и диагностика");
  await field(page, "Описание на аварията").fill("Искри");
  await field(page, "Код за грешка").fill("E-7");
  await field(page, "Наблюдавани симптоми").fill("Мирис на изгоряло");
  await field(page, "Допълнителни бележки").fill("Спряна");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "breakdown.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(page.getByAltText("Авария", { exact: true })).toBeVisible();
  await press(page, "Регистрирай авария");
  await expect.poll(() => store.tables.asset_incidents.length).toBe(1);
  await expect(field(page, "Описание на аварията")).toHaveValue("");
  await expect(field(page, "Код за грешка")).toHaveValue("");
  await expect(field(page, "Наблюдавани симптоми")).toHaveValue("");
  await expect(field(page, "Допълнителни бележки")).toHaveValue("");
  await expect(page.getByAltText("Авария", { exact: true })).toHaveCount(0);
});

test("lists come in an order a person expects, not by their hidden ids", async ({ page }) => {
  const store = await mockMaintenance(page);
  for (const n of [2, 11, 3])
    addJob(store, n, {
      status: "completed",
      completed_at: { 2: "2026-09-30T22:30:00Z", 3: "2026-10-31T22:30:00Z", 11: "2026-11-30T22:30:00Z" }[n],
      final_cause: `Причина ${n}`,
      solution: "Смяна",
    });
  for (const name of ["Ремък", "Болт 10", "Болт 9"]) addPart(store, name);
  store.tables.maintenance_costs = store.tables.work_orders.map((j) => ({
    job_id: j.id,
    currency: "EUR",
    parts: 1,
    labor: 1,
    external: 0,
    transport: 0,
    extra: 0,
    estimated_loss: null,
    parts_snapshot: [],
  }));
  await refresh(page);
  await expect(page.locator(".am-record p")).toHaveText([/Причина 11/, /Причина 3/, /Причина 2/]);
  await section(page, "Сервизни задачи");
  await expect(page.locator("tbody .text-button")).toHaveText([/^#11/, /^#3/, /^#2/]);
  await section(page, "Склад");
  await expect(page.locator("tbody .text-button")).toHaveText(["Болт 9", "Болт 10", "Ремък"]);
  await section(page, "Разходи и подмяна");
  await field(page, "Групиране на разходите").selectOption("month");
  // 22:30 UTC on 31 October and 30 November is already the next month in Bulgaria.
  await expect(
    page.locator(".recharts-wrapper text").filter({ hasText: /^2026/ }),
  ).toHaveText(["2026-10", "2026-11", "2026-12"]);
});

test("saving the prices says so, and the comparison takes them", async ({ page }) => {
  await mockMaintenance(page);
  await section(page, "Разходи и подмяна");
  await field(page, "Цена на предстоящия ремонт сега").fill("500");
  await field(page, "Живот нова години").fill("12");
  await field(page, "Цена на нова машина").fill("9000");
  await press(page, "Запази финансовите параметри");
  await expect(field(page, "Цена на новата машина")).toHaveValue("9000");
  // What was typed in the comparison itself stays.
  await expect(field(page, "Живот нова години")).toHaveValue("12");
  await expect(field(page, "Цена на предстоящия ремонт сега")).toHaveValue("500");
  await expect(page.getByText("Записът е запазен.")).toBeVisible();
});

test("a currency is kept as the three capital letters the repairs need", async ({ page }) => {
  await mockMaintenance(page);
  await section(page, "Разходи и подмяна");
  const currency = field(page, "Валута на машината");
  await currency.fill("eur");
  const body = await sent(page, "save_asset_passport", () =>
    press(page, "Запази финансовите параметри"),
  );
  expect(body.p_data.currency).toBe("EUR");
  let calls = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/rpc/save_asset_passport")) calls++;
  });
  await currency.fill("лв");
  await press(page, "Запази финансовите параметри");
  await expect(page.getByText("Валутата се пише с три латински букви", { exact: false })).toBeVisible();
  expect(calls).toBe(0);
});

test("half a part can be typed on the keyboard", async ({ page }) => {
  const store = await mockMaintenance(page);
  addPart(store, "Масло");
  addJob(store, 1);
  await refresh(page);
  await section(page, "Сервизни задачи");
  await press(page, "#1 · Ремонт 1");
  await field(page, "Реално използвани Масло").pressSequentially("0.5");
  await expect(field(page, "Реално използвани Масло")).toHaveValue("0.5");
});

test("an unknown section in the address opens the passports", async ({ page }) => {
  await mockMaintenance(page);
  await page.goto("/#maintenance?tab=nothing");
  await expect(page.getByRole("tab", { name: "Паспорти" })).toHaveAttribute("aria-selected", "true");
});

test("a machine the company does not have is not shown as another one", async ({ page }) => {
  await mockMaintenance(page);
  await page.goto("/#maintenance?tab=assets&asset=00000000-0000-4000-c000-00000000dead");
  const picker = field(page, "Избрана сервизна машина");
  await expect(page.getByText(/Паспортът от адреса не е достъпен/)).toBeVisible();
  await expect(picker.locator("option:checked")).toHaveText("Няма избрана машина");
  await picker.selectOption({ label: "Тестова машина" });
  await expect(page.getByText(/Паспортът от адреса не е достъпен/)).toHaveCount(0);
  await expect(picker.locator("option")).toHaveCount(1);
});

test("a vote that did not go through is forgotten once it does", async ({ page }) => {
  const { tables, workspace } = await mockMaintenance(page);
  tables.maintenance_knowledge.push({
    id: crypto.randomUUID(), job_id: null, workspace_id: workspace, manufacturer: "Test Maker", model: "TEST-1",
    code: "E-1", category: "", symptoms: "Шум", cause: "Лагер", solution: "Смяна", confirmed: true,
  });
  let fails = true;
  await page.route("**/rpc/vote_repair_knowledge", (route) =>
    fails ? route.fulfill({ status: 400, json: { code: "22023", message: "Knowledge unavailable" } }) : route.fulfill({ json: null }),
  );
  await refresh(page);
  await section(page, "База знания");
  await press(page, "Полезно решение");
  await expect(page.locator(".note.error")).toHaveCount(1);
  fails = false;
  await press(page, "Полезно решение");
  await expect(page.locator(".note.error")).toHaveCount(0);
});

test("a solution names its work order, and nothing empty leaves a dot behind", async ({ page }) => {
  const store = await mockMaintenance(page);
  const { tables, workspace } = store;
  Object.assign(tables.asset_passports[0], { manufacturer: "", model: "" });
  const job = addJob(store, 7, { status: "completed", completed_at: "2026-12-02T08:00:00Z" });
  tables.maintenance_knowledge.push({
    id: crypto.randomUUID(), job_id: job, workspace_id: workspace, manufacturer: "", model: "",
    code: "E-1", category: "", symptoms: "Шум", cause: "Лагер", solution: "Смяна", confirmed: true,
  });
  addPart(store, "Ремък", { catalogue: "R-5", manufacturer: "" });
  await refresh(page);
  await section(page, "База знания");
  await expect(page.getByRole("heading", { name: "E-1", exact: true })).toBeVisible();
  await expect(page.getByText("Задача #7", { exact: true })).toBeVisible();
  await section(page, "Склад");
  await expect(page.getByText("R-5", { exact: true })).toBeVisible();
  const dangling = (await page.locator("#main-content").innerText())
    .split("\n")
    .filter((line) => /^\s*·.|.·\s*$/.test(line));
  expect(dangling).toEqual([]);
});

test("in English nothing on the way stays Bulgarian but what people typed", async ({ page }) => {
  const store = await mockMaintenance(page);
  store.tables.asset_passports[0].data = {
    temperatureLimit: 50,
    warrantyEnd: new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10),
  };
  store.tables.asset_observations.push({
    id: crypto.randomUUID(),
    asset_id: store.assetId,
    measured_at: new Date(Date.now() - 3_600_000).toISOString(),
    metric: "temperature",
    value: 61,
    unit: "°C",
    source: "Термометър",
  });
  // A title that is also a word of the interface is translated with it.
  addJob(store, 1, { due_at: "2026-12-05T10:00:00Z", title: "Гресиране на ролките" });
  await page.evaluate(() => localStorage.setItem("factorymind.language", "en"));
  await page.reload();
  await expect(
    page.getByText("Temperature: the entered limit has been reached (61 °C; source: Термометър)"),
  ).toBeVisible();
  await expect(page.getByText(/^\d+ days left$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Purchase and warranty Dates, terms and whom to call. 1 of 6" })).toBeVisible();
  await page.getByRole("tab", { name: "Work orders" }).click();
  await expect(page.getByRole("cell", { name: "5 Dec 2026, 12:00", exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /Гресиране на ролките/ }).getByText("Overdue", { exact: true })).toBeVisible();
  await press(page, "#1 · Гресиране на ролките");
  await expect(page.getByRole("heading", { name: "Work order #1 · Гресиране на ролките" })).toBeVisible();
  await refuse(page, "save_work_order", "Start must precede due date");
  await press(page, "Save work order");
  await expect(page.getByText("The start must be before the due date.")).toBeVisible();
});

test("repair or replace answers in words, and a reading at its limit stands out", async ({ page }) => {
  const store = await mockMaintenance(page);
  store.tables.asset_passports[0].data = { temperatureLimit: 50 };
  for (const value of [61, 40])
    store.tables.asset_observations.push({
      id: crypto.randomUUID(),
      asset_id: store.assetId,
      measured_at: new Date(Date.now() - value * 60_000).toISOString(),
      metric: "temperature",
      value,
      unit: "°C",
      source: "Термометър",
    });
  store.tables.asset_finance.push({
    asset_id: store.assetId,
    workspace_id: store.workspace,
    data: {
      replacementPrice: 30000, installationCost: 2000, saleValue: 4000, annualRepair: 6000, replacementAnnualRepair: 1000,
      annualEnergyKwh: 40000, replacementAnnualEnergyKwh: 25000, electricityPrice: 0.2, annualOutput: 100000,
      replacementAnnualOutput: 110000, unitMargin: 0.1, discountRate: 0.06, remainingLife: 6, replacementLife: 12, currency: "EUR",
    },
  });
  await page.reload();
  await section(page, "Състояние");
  await expect(page.getByRole("row", { name: /61 °C/ })).toContainText("Достигнат праг");
  await expect(page.getByRole("row", { name: /40 °C/ })).not.toContainText("Достигнат праг");
  await section(page, "Разходи и подмяна");
  await field(page, "Цена на предстоящия ремонт сега").fill("8000");
  await expect(page.getByText("Подмяната е по-изгодна", { exact: true })).toBeVisible();
  await field(page, "Период на сравнение години").selectOption("1");
  await expect(page.getByText("Ремонтът е по-изгоден", { exact: true })).toBeVisible();
});

/** Holds the answer to the next reading of a list until it is let go. */
async function hold(page: Page, table: string) {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(`**/rest/v1/${table}?**`, async (route) => {
    await held;
    await route.fallback();
  });
  return release;
}

test("what is typed in the passport while it saves is still there after", async ({ page }) => {
  await mockMaintenance(page);
  await part(page, "Машината").click();
  await part(page, "Покупка и гаранция").click();
  await field(page, "Сериен номер").fill("SN-1");
  const release = await hold(page, "asset_passports");
  await sent(page, "save_asset_passport", () => press(page, "Запази"));
  await field(page, "Доставчик").fill("Метал ООД");
  await field(page, "Предупреждения за гаранция дни").fill("45,5");
  release();
  await expect(page.getByText("Записът е запазен.")).toBeVisible();
  await expect(field(page, "Сериен номер")).toHaveValue("SN-1");
  await expect(field(page, "Доставчик")).toHaveValue("Метал ООД");
  await expect(field(page, "Предупреждения за гаранция дни")).toHaveValue("45,5");
  await refresh(page);
  await expect(field(page, "Доставчик")).toHaveValue("Метал ООД");
  const body = await sent(page, "save_asset_passport", () => press(page, "Запази"));
  expect(body.p_data).toMatchObject({ supplier: "Метал ООД", warrantyWarningDays: [45, 5] });
});

test("a price typed while the last one saves is still there after", async ({ page }) => {
  await mockMaintenance(page);
  await section(page, "Разходи и подмяна");
  await field(page, "Валута на машината").fill("eur");
  const release = await hold(page, "asset_finance");
  await sent(page, "save_asset_passport", () => press(page, "Запази финансовите параметри"));
  await field(page, "Валута на машината").fill("usd");
  release();
  await expect(page.getByText("Записът е запазен.")).toBeVisible();
  await expect(field(page, "Валута на машината")).toHaveValue("USD");
});

test("a photo from a phone goes with the breakdown, and the same one can be picked again", async ({ page }) => {
  const store = await mockMaintenance(page);
  await page.goto("/#maintenance");
  await section(page, "Аварии и диагностика");
  // As from a phone's camera: many megabytes, full of detail.
  const photo = Buffer.from(
    await page.evaluate(async () => {
      const side = 2400,
        canvas = new OffscreenCanvas(side, side),
        paint = canvas.getContext("2d")!,
        image = paint.createImageData(side, side),
        dots = new Uint32Array(image.data.buffer);
      for (let i = 0, n = 1; i < dots.length; i++) {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
        dots[i] = n | 0xff000000;
      }
      paint.putImageData(image, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 })).arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    }),
    "base64",
  );
  expect(photo.length).toBeGreaterThan(3 * 1024 * 1024);
  const pick = page.locator("label", { hasText: "Снимка от аварията" }).locator("input[type=file]");
  await pick.setInputFiles({ name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByAltText("Авария")).toBeVisible();
  // Empty again, so the same file still counts as a change.
  expect(await pick.evaluate((input: HTMLInputElement) => input.files!.length)).toBe(0);
  await field(page, "Описание на аварията").fill("Скъсан ремък");
  await press(page, "Регистрирай авария");
  await expect.poll(() => store.tables.asset_incidents.length).toBe(1);
  const saved = store.tables.asset_incidents[0].photo as string;
  expect(saved).toMatch(/^data:image\/png;base64,/);
  // The base takes no more.
  expect(saved.length).toBeLessThanOrEqual(200000);
});

test("lists that do not load are unknown, not zero, and a failed refresh keeps the page", async ({ page }) => {
  await mockMaintenance(page);
  let down = true;
  await page.route("**/rest/v1/work_orders*", (r) =>
    down ? r.fulfill({ status: 500, json: { code: "XX000", message: "internal failure" } }) : r.fallback(),
  );
  await page.goto("/#maintenance?tab=assets");
  await page.reload();
  const tasks = page.locator(".service-status").getByRole("button", { name: /^Незавършени задачи/ });
  const failed = page.getByText("Нещо се обърка. Опитайте отново. (internal failure)");
  await expect(failed).toBeVisible();
  await expect(tasks).toContainText("—");
  await expect(page.getByRole("heading", { name: "Сервизните записи не се заредиха" })).toBeVisible();
  await expect(page.locator(".tower-lamp.lit")).toHaveCount(0);
  const refresh = page.locator(".am-refresh");
  down = false;
  await refresh.click();
  await expect(tasks).toContainText("0");
  await expect(failed).toHaveCount(0);
  const serial = page.getByLabel("Сериен номер", { exact: true });
  await part(page, "Машината").click();
  await serial.fill("SN-77");
  down = true;
  await refresh.click();
  await expect(failed).toBeVisible();
  await expect(tasks).toContainText("0");
  await expect(serial).toHaveValue("SN-77");
});

test("the service page says first what is urgent, and leads to it", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("factorymind.lite-motion.v1", "off"));
  const store = await mockMaintenance(page);
  const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
  const asset_id = store.tables.asset_passports[0].id;
  const job = (id: string, more: object) => ({
    id, asset_id, number: 1, title: `Задача ${id}`, description: "", type: "preventive", priority: "medium",
    status: "planned", incident_id: null, assignee_id: null, start_at: null, due_at: null, notes: "", created_at: day(-9), ...more,
  });
  await page.goto("/#maintenance?tab=assets");
  await page.reload();
  const status = page.locator(".service-status"),
    title = status.getByRole("heading"),
    lit = page.locator(".tower-lamp.lit");
  await expect(title).toHaveText("Няма нищо спешно");
  await expect(lit).toHaveClass(/green/);
  // With nothing recorded yet the way to begin is on top; afterwards it goes under the work.
  const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
  expect(await top(".am-onboarding")).toBeLessThan(await top(".am-tabs"));

  store.tables.work_orders.push(job("a", { due_at: day(-2) }), job("b", { due_at: day(5) }));
  await page.locator(".am-refresh").click();
  await expect(title).toHaveText("Една задача е просрочена");
  await expect(status).toContainText("Задача a");
  await expect(lit).toHaveClass(/amber/);
  expect(await top(".am-onboarding")).toBeGreaterThan(await top(".am-tabs"));

  store.tables.asset_incidents.push({
    id: "i1", asset_id, occurred_at: day(-1), code: "E1", description: "Лентата спря", symptoms: "", severity: "high", notes: "",
  });
  await page.locator(".am-refresh").click();
  await expect(title).toHaveText("Една авария чака ремонт");
  await expect(status).toContainText("Тестова машина");
  // One lamp at a time: the late job keeps its row, but not the light.
  await expect(lit).toHaveClass(/red/);
  await status.getByRole("button", { name: "Виж авариите" }).click();
  const open = page.getByRole("tab", { name: "Аварии и диагностика" });
  await expect(open).toHaveAttribute("aria-selected", "true");
  // The line under the sections has come to the open one.
  await expect
    .poll(() =>
      page.locator(".am-tabs").evaluate((bar) => {
        const line = getComputedStyle(bar, "::after"),
          tab = bar.querySelector<HTMLElement>('[aria-selected="true"]')!;
        return Math.abs(parseFloat(line.translate) - tab.offsetLeft) + Math.abs(parseFloat(line.width) - tab.offsetWidth);
      }),
    )
    .toBeLessThan(2);

  // The finished repair ends the breakdown.
  store.tables.work_orders.push(job("r", { incident_id: "i1", type: "repair", status: "completed" }));
  await page.locator(".am-refresh").click();
  await expect(title).toHaveText("Една задача е просрочена");
});

test("the knowledge base invites when empty, and searches by machine and code too", async ({ page }) => {
  const { tables, workspace } = await mockMaintenance(page);
  await refresh(page);
  await section(page, "База знания");
  await expect(page.getByText(/Тук се събират решенията от ремонтите/)).toBeVisible();
  await expect(field(page, "Избрана сервизна машина")).toHaveCount(0);
  const solved = (code: string, symptoms: string) => ({
    id: crypto.randomUUID(), job_id: null, workspace_id: workspace, manufacturer: "Siemens", model: "S7", code,
    category: "", symptoms, cause: "Лагер", solution: "Смяна", confirmed: true,
  });
  tables.maintenance_knowledge.push(solved("E-14", "Шум"), solved("E-20", "Теч"));
  await refresh(page);
  await expect(page.locator(".knowledge-case")).toHaveCount(2);
  await field(page, "Търси в решенията").fill("e-14");
  await expect(page.locator(".knowledge-case")).toHaveCount(1);
  await expect(page.locator(".knowledge-case")).toContainText("Шум");
  await field(page, "Търси в решенията").fill("няма такова");
  await expect(page.getByText("Няма решение, което да отговаря на търсенето.")).toBeVisible();
});

test("records still on the way are not called none", async ({ page }) => {
  await mockMaintenance(page);
  let arrive = () => {};
  const held = new Promise<void>((ok) => (arrive = ok));
  await page.route("**/rest/v1/maintenance_knowledge**", async (route) => {
    await held;
    await route.fallback();
  });
  await page.route("**/rpc/maintenance_scheduler_status", (route) => route.fulfill({ status: 500, json: { message: "down" } }));
  await page.goto("/#maintenance?tab=knowledge");
  await page.reload();
  await expect(page.locator(".am-waiting")).toBeVisible();
  await expect(page.getByText(/Тук се събират решенията/)).toHaveCount(0);
  arrive();
  await expect(page.getByText(/Тук се събират решенията/)).toBeVisible();
  // The server did not say whether it checks the deadlines, so the page does not claim either.
  await section(page, "Известия");
  await expect(page.getByRole("button", { name: "Провери сроковете сега" })).toBeVisible();
  await expect(page.getByText(/Сроковете/)).toHaveCount(0);
});

test("many notices unfold and fold back", async ({ page }) => {
  const { tables, workspace } = await mockMaintenance(page);
  for (let i = 0; i < 4; i++)
    tables.maintenance_notifications.push({
      id: crypto.randomUUID(), workspace_id: workspace, asset_id: null, part_id: null, job_id: null,
      category: "warranty", priority: "low", title: `Известие ${i}`, dedup_key: `warranty:${i}`,
      created_at: new Date(Date.now() - (i + 30) * 3600e3).toISOString(),
    });
  await refresh(page);
  await section(page, "Известия");
  const cards = page.locator(".am-notice");
  await expect(cards).toHaveCount(1);
  await press(page, "Покажи още 3 известия");
  await expect(cards).toHaveCount(4);
  await press(page, "Събери известията");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Известие 0");
});
