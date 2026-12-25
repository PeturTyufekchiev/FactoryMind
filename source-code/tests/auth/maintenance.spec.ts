import { test, expect, type Page } from "@playwright/test";
import { mockMaintenance } from "./maintenance-fixture";
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
/** The bell shows the notices in place; the section is one more press away. */
const openNotices = async (page: Page) => {
  await page.getByRole("button", { name: /^Сервизни известия/ }).click();
  await page.getByRole("button", { name: "Всички известия" }).click();
};
const saveTask = (page: Page) =>
  page
    .getByRole("button", { name: "Запази сервизната задача", exact: true })
    .click();
test("passport is persistent, QR is private and operator cannot edit technical or financial data", async ({
  page,
}) => {
  await mockMaintenance(page, "operator");
  await expect(
    page.getByRole("heading", {
      name: "Паспорт · Тестова машина",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "QR паспорт Тестова машина" }),
  ).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect(
    page.getByRole("tab", { name: "Разходи и подмяна" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Сериен номер", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Аварии и диагностика" }).click();
  await page
    .getByLabel("Описание на аварията", { exact: true })
    .fill("Тестов наблюдаван шум");
  await page.getByLabel("Код за грешка", { exact: true }).fill("TEST-E1");
  await page
    .getByRole("button", { name: "Регистрирай авария", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Възможни причини от сходни записи" }),
  ).toBeVisible();
  await expect(
    page.getByText("Недостатъчно информация за обоснована причина.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Създай сервизна задача от аварията" }),
  ).toHaveCount(0);
});
test("editor workflow registers fault, creates task, receives stock and completes a repair with history", async ({
  page,
}) => {
  const { tables } = await mockMaintenance(page, "editor");
  await page.getByRole("button", { name: /^Машината/ }).click();
  await page.getByLabel("Сериен номер", { exact: true }).fill("TEST-SERIAL-01");
  await page.getByRole("button", { name: "Запази", exact: true }).click();
  await expect
    .poll(() => tables.asset_passports[0].data)
    .toMatchObject({ serial: "TEST-SERIAL-01" });
  await page.getByRole("tab", { name: "Аварии и диагностика" }).click();
  await page
    .getByLabel("Описание на аварията", { exact: true })
    .fill("TEST bearing noise");
  await page.getByLabel("Код за грешка", { exact: true }).fill("TEST-E1");
  await page
    .getByRole("button", { name: "Регистрирай авария", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Създай сервизна задача от аварията" })
    .click();
  await page
    .getByRole("button", { name: "Запази сервизната задача", exact: true })
    .click();
  await expect.poll(() => tables.work_orders.length).toBe(1);
  await page.getByRole("tab", { name: "Склад", exact: true }).click();
  await page
    .getByLabel("Наименование на частта", { exact: true })
    .fill("TEST лагер");
  await page
    .getByLabel("Каталожен номер", { exact: true })
    .fill("TEST-PART-01");
  await page.getByLabel("Минимална наличност", { exact: true }).fill("2");
  await page
    .getByRole("button", { name: "Запази резервната част", exact: true })
    .click();
  await expect.poll(() => tables.spare_parts.length).toBe(1);
  await page
    .getByLabel("Част за движение", { exact: true })
    .selectOption(String(tables.spare_parts[0].id));
  await page.getByLabel("Количество на движението", { exact: true }).fill("5");
  await page
    .getByLabel("Основание за движението", { exact: true })
    .fill("Тестова доставка");
  await page
    .getByRole("button", { name: "Запиши складовото движение", exact: true })
    .click();
  await expect.poll(() => tables.spare_parts[0].quantity).toBe(5);
  await page.getByRole("tab", { name: "Сервизни задачи", exact: true }).click();
  await page.getByRole("button", { name: /#1 · Проверка/ }).click();
  await page
    .getByLabel("Част за ремонта", { exact: true })
    .selectOption(String(tables.spare_parts[0].id));
  await page.getByLabel("Количество за резервиране", { exact: true }).fill("3");
  await page
    .getByRole("button", { name: "Резервирай / освободи", exact: true })
    .click();
  await page.getByLabel("Отработени часове труд", { exact: true }).fill("2");
  await page
    .getByLabel("Продължителност на ремонта часове", { exact: true })
    .fill("1");
  await page
    .getByLabel("Окончателна причина", { exact: true })
    .fill("Потвърдена тестова причина");
  await page
    .getByLabel("Приложено решение", { exact: true })
    .fill("Документирано тестово решение");
  await page
    .getByText("Потвърждавам, че отговорен квалифициран техник", {
      exact: false,
    })
    .click();
  await page
    .getByRole("button", {
      name: "Приключи ремонта и изпиши частите",
      exact: true,
    })
    .click();
  await expect.poll(() => tables.work_orders[0].status).toBe("completed");
  await expect.poll(() => tables.spare_parts[0].quantity).toBe(2);
  await page.getByRole("tab", { name: "Паспорти", exact: true }).click();
  await expect(
    page.getByText(
      "Потвърдена тестова причина → Документирано тестово решение",
    ),
  ).toBeVisible();
});
for (const mobile of [false, true])
  test(`maintenance calendar and notification centre ${mobile ? "mobile" : "desktop"} layout`, async ({
    page,
  }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await mockMaintenance(page);
    await page.getByRole("tab", { name: "Календар", exact: true }).click();
    const view = page.getByRole("group", { name: "Изглед на календара" });
    await view.getByRole("button", { name: "Седмица" }).click();
    await expect(page.locator(".am-calendar>section")).toHaveCount(7);
    await view.getByRole("button", { name: "Ден" }).click();
    await expect(page.locator(".am-calendar>section")).toHaveCount(1);
    await page.getByRole("tab", { name: "Известия", exact: true }).click();
    await page
      .getByRole("button", { name: "Провери сроковете сега", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Планирана профилактика",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Маркирай като прочетено", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Маркирай като прочетено",
        exact: true,
      }),
    ).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBeLessThanOrEqual(1);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.screenshot({
      path: test
        .info()
        .outputPath(`maintenance-${mobile ? "mobile" : "desktop"}.png`),
      fullPage: true,
      animations: "disabled",
    });
  });
test.describe("calendar in Bulgarian time", () => {
  test.use({ timezoneId: "Europe/Sofia" });
  const job = (workspace: string, assetId: string, due_at: string) => ({
    id: crypto.randomUUID(),
    number: 7,
    workspace_id: workspace,
    asset_id: assetId,
    incident_id: null,
    type: "repair",
    title: "Смяна на лагер",
    description: "",
    assignee_id: null,
    due_at,
    start_at: null as string | null,
    priority: "medium",
    status: "planned",
    notes: "",
    recurrence_days: null,
    created_at: "2026-11-25T08:00:00Z",
    completed_at: null,
  });
  test("a month shows every one of its days", async ({ page }) => {
    const { tables, workspace, assetId } = await mockMaintenance(page);
    tables.work_orders.push(job(workspace, assetId, "2026-12-31T10:00:00Z"));
    await page.getByRole("button", { name: "Обнови", exact: true }).click();
    await page.getByRole("tab", { name: "Календар", exact: true }).click();
    const date = page.getByLabel("Дата на календара", { exact: true }),
      days = page.locator(".am-calendar>section");
    const shown: number[] = [];
    for (const year of [2027, 2028])
      for (let month = 1; month <= 12; month++) {
        await date.fill(`${year}-${String(month).padStart(2, "0")}-15`);
        shown.push(await days.count());
      }
    const common = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    expect(shown).toEqual([...common, ...common.with(1, 29)]);
    await date.fill("2026-12-10");
    await expect(days).toHaveCount(31);
    await expect(days.last()).toContainText("Смяна на лагер");
  });
  for (const [season, due, start, from, to, movedDue, movedStart] of [
    ["winter", "2026-12-22T22:30:00Z", "2026-12-21T06:00:00Z", "2026-12-23", "2026-12-25", "2026-12-24T22:30:00.000Z", "2026-12-23T06:00:00.000Z"],
    ["summer", "2027-07-14T21:30:00Z", null, "2027-07-15", "2027-07-20", "2027-07-19T21:30:00.000Z", null],
    // Clocks go forward on 28 March 2027: 00:30 stays 00:30, and 08:00 stays 08:00.
    ["into summer time", "2027-03-26T22:30:00Z", "2027-03-26T06:00:00Z", "2027-03-27", "2027-03-30", "2027-03-29T21:30:00.000Z", "2027-03-29T05:00:00.000Z"],
  ] as const)
    test(`a task after midnight stands and moves by its local day (${season})`, async ({
      page,
    }) => {
      // The whole month fits, so nothing scrolls while the mouse is held.
      await page.setViewportSize({ width: 1280, height: 2400 });
      const { tables, workspace, assetId } = await mockMaintenance(page);
      Object.assign(tables.asset_passports[0], {
        data: { nextService: from, warrantyEnd: from },
      });
      tables.work_orders.push({
        ...job(workspace, assetId, due),
        start_at: start,
      });
      await page.getByRole("button", { name: "Обнови", exact: true }).click();
      await page.getByRole("tab", { name: "Календар", exact: true }).click();
      await page.getByLabel("Дата на календара", { exact: true }).fill(from);
      const day = (date: string) =>
        page.locator(".am-calendar>section").nth(Number(date.slice(8)) - 1);
      const task = day(from).getByRole("button", { name: /Смяна на лагер/ });
      await expect(task).toContainText("00:30");
      // Dates without an hour stay where they were typed.
      await expect(day(from)).toContainText("Профилактика · Тестова машина");
      await expect(day(from)).toContainText("Гаранция · Тестова машина");
      await task.hover();
      await page.mouse.down();
      // The browser starts a drag only after a second move.
      await day(to).hover();
      await day(to).hover();
      await page.mouse.up();
      await expect(
        day(to).getByRole("button", { name: /Смяна на лагер/ }),
      ).toContainText("00:30");
      expect(tables.work_orders[0]).toMatchObject({
        due_at: movedDue,
        start_at: movedStart,
      });
    });
  test("a pressed day unfolds under its week, and the month turns by button and by swipe", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const { tables, workspace, assetId } = await mockMaintenance(page);
    for (const n of [1, 2, 3, 4])
      tables.work_orders.push({
        ...job(workspace, assetId, "2026-12-10T10:00:00Z"),
        title: `Задача ${n}`,
        priority: n === 4 ? "critical" : "low",
      });
    await page.getByRole("button", { name: "Обнови", exact: true }).click();
    await page.getByRole("tab", { name: "Календар", exact: true }).click();
    const date = page.getByLabel("Дата на календара", { exact: true }),
      title = page.locator(".calendar-bar h3"),
      unfolded = page.locator(".calendar-unfold");
    await date.fill("2026-12-01");
    // 1 December 2026 is a Tuesday.
    await expect(page.locator(".am-calendar>section").first()).toHaveCSS("grid-column-start", "2");
    const tenth = page.getByRole("button", { name: "четвъртък, 10 декември · 4 събития" });
    await tenth.click();
    await expect(tenth).toHaveAttribute("aria-expanded", "true");
    await expect(date).toHaveValue("2026-12-10");
    await expect(unfolded.getByRole("button")).toHaveCount(4);
    // The urgent one comes last in the day, but its box shows it before "+1".
    await expect(page.locator(".am-calendar>section").nth(9).locator(".calendar-event").first()).toContainText("Задача 4");
    await tenth.click();
    await expect(unfolded).toHaveCount(0);
    await page.getByRole("button", { name: "Напред в календара" }).click();
    await expect(title).toHaveText(/януари 2027/);
    const swipe = (from: number, to: number) =>
      page.locator(".am-calendar").evaluate(
        (el, [from, to]) => {
          const at = (clientX: number) => [new Touch({ identifier: 1, target: el, clientX, clientY: 300 })];
          el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: at(from), changedTouches: at(from) }));
          el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: at(to) }));
        },
        [from, to],
      );
    await swipe(80, 260);
    await expect(title).toHaveText(/декември 2026/);
    await swipe(200, 180);
    await expect(title).toHaveText(/декември 2026/);
    await page.getByRole("button", { name: /^Ремонт/ }).click();
    await expect(page.getByRole("button", { name: /^Ремонт 4/ })).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
  test("just after midnight the calendar opens on the new local day", async ({
    page,
  }) => {
    await mockMaintenance(page);
    // 22:30 UTC last night: already today in Bulgaria, and the session is valid.
    const today = new Date().toISOString().slice(0, 10);
    await page.clock.setFixedTime(Date.parse(today) - 90 * 60_000);
    await page.getByRole("tab", { name: "Календар", exact: true }).click();
    await expect(
      page.getByLabel("Дата на календара", { exact: true }),
    ).toHaveValue(today);
  });
});
test.describe("the section and the address agree", () => {
  const second = "00000000-0000-4000-c000-000000000003";
  const tab = (page: Page, name: string) =>
    page.getByRole("tab", { name, exact: true });
  const machine = (page: Page) =>
    page.getByLabel("Избрана сервизна машина", { exact: true });
  async function open(page: Page) {
    const store = await mockMaintenance(page);
    store.tables.asset_passports.push({
      ...store.tables.asset_passports[0],
      id: second,
      machine_id: "second-machine",
      name: "Втора машина",
    });
    await page.getByRole("button", { name: "Обнови", exact: true }).click();
    await expect(machine(page).locator("option")).toHaveCount(2);
    return store;
  }
  const bell = (page: Page) => openNotices(page);
  async function measure(page: Page, tables: Record<string, unknown[]>) {
    const before = tables.asset_observations.length;
    await page
      .getByLabel("Измерена стойност °C", { exact: true })
      .fill("61");
    await page
      .getByLabel("Източник на измерването", { exact: true })
      .fill("Термометър");
    await page.getByRole("button", { name: "Запиши измерването" }).click();
    await expect(page.getByText("Записът е запазен.")).toBeVisible();
    expect(tables.asset_observations).toHaveLength(before + 1);
  }
  test("a save keeps the section and the machine, and the bell opens the notices every time", async ({
    page,
  }) => {
    const { tables } = await open(page);
    await bell(page);
    await expect(tab(page, "Известия")).toHaveAttribute("aria-selected", "true");
    await tab(page, "Състояние").click();
    await machine(page).selectOption(second);
    await measure(page, tables);
    await expect(tab(page, "Състояние")).toHaveAttribute("aria-selected", "true");
    await expect(machine(page)).toHaveValue(second);
    expect(tables.asset_observations[0]).toMatchObject({ asset_id: second });
    await bell(page);
    await expect(tab(page, "Известия")).toHaveAttribute("aria-selected", "true");
    await expect(machine(page)).toHaveCount(0);
    await tab(page, "Паспорти").click();
    await expect(machine(page)).toHaveValue(second);
  });
  test("Back returns to the section before, then to the page before", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "Обзор", exact: true }).click();
    await page.getByRole("button", { name: "Сервиз", exact: true }).click();
    await tab(page, "Склад").click();
    await bell(page);
    await expect(tab(page, "Известия")).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(tab(page, "Склад")).toHaveAttribute("aria-selected", "true");
    await page.reload();
    await expect(tab(page, "Склад")).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(tab(page, "Паспорти")).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page).toHaveURL(/#overview$/);
  });
  for (const link of ["asset", "machine"])
    test(`a link with ?${link}= opens its machine even when the passports load late`, async ({
      page,
    }) => {
      const { tables, workspace } = await open(page);
      await page.route("**/rest/v1/asset_passports**", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 700));
        await route.fallback();
      });
      await page.goto(
        link === "asset"
          ? `/#maintenance?workspace=${workspace}&asset=${second}`
          : "/#maintenance?machine=second-machine",
      );
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Паспорт · Втора машина" }),
      ).toBeVisible();
      await tab(page, "Състояние").click();
      await measure(page, tables);
      await expect(machine(page)).toHaveValue(second);
      await bell(page);
      await expect(tab(page, "Известия")).toHaveAttribute("aria-selected", "true");
      await tab(page, "Състояние").click();
      await expect(machine(page)).toHaveValue(second);
    });
});
test.describe("a task is created once", () => {
  /** Saves, presses save again and checks that only one task exists. */
  async function saveTwice(page: Page, tasks: unknown[]) {
    await saveTask(page);
    await expect(page.getByText("Записът е запазен.")).toBeVisible();
    await expect(field(page, "Заглавие на задачата")).toHaveValue("");
    await saveTask(page);
    await expect(page.getByText("Записът е запазен.")).toBeVisible();
    await page.waitForTimeout(300);
    expect(tasks).toHaveLength(1);
  }
  test("typed by hand; an error keeps what was typed, and an edit stays filled in", async ({
    page,
  }) => {
    const { tables, assetId } = await mockMaintenance(page);
    await page.getByRole("tab", { name: "Сервизни задачи" }).click();
    await page.reload(); // The address opens the form before the machines load.
    await field(page, "Заглавие на задачата").fill("Смяна на ремък");
    await field(page, "Бележки от техника").fill("Вземи размера");
    await page.route(
      "**/rpc/save_work_order",
      (route) => route.fulfill({ status: 400, json: { message: "Няма връзка" } }),
      { times: 1 },
    );
    await saveTask(page);
    await expect(page.getByText("Няма връзка")).toBeVisible();
    await expect(field(page, "Заглавие на задачата")).toHaveValue("Смяна на ремък");
    await expect(field(page, "Бележки от техника")).toHaveValue("Вземи размера");
    await saveTwice(page, tables.work_orders);
    expect(tables.work_orders[0]).toMatchObject({
      asset_id: assetId,
      title: "Смяна на ремък",
    });
    await expect(field(page, "Бележки от техника")).toHaveValue("");
    await page.getByRole("button", { name: /#1 · Смяна на ремък/ }).click();
    await field(page, "Бележки от техника").fill("Готов размер");
    await saveTask(page);
    await expect(page.getByText("Записът е запазен.")).toBeVisible();
    await expect(field(page, "Заглавие на задачата")).toHaveValue("Смяна на ремък");
    await expect(field(page, "Бележки от техника")).toHaveValue("Готов размер");
    expect(tables.work_orders).toHaveLength(1);
  });
  test("from an incident, and the next task is not tied to it", async ({ page }) => {
    const { tables, assetId } = await mockMaintenance(page);
    const incident = crypto.randomUUID();
    tables.asset_incidents.push({
      id: incident,
      asset_id: assetId,
      code: "E1",
      description: "Шум",
      symptoms: "",
      severity: "high",
      occurred_at: "2026-12-20T08:00:00Z",
    });
    await page.getByRole("button", { name: "Обнови", exact: true }).click();
    await page.getByRole("tab", { name: "Аварии и диагностика" }).click();
    await page
      .getByRole("button", { name: "Създай сервизна задача от аварията" })
      .click();
    await expect(field(page, "Заглавие на задачата")).toHaveValue("Проверка E1");
    await saveTwice(page, tables.work_orders);
    expect(tables.work_orders[0]).toMatchObject({ incident_id: incident });
    await field(page, "Заглавие на задачата").fill("Друга задача");
    await saveTask(page);
    await expect.poll(() => tables.work_orders.length).toBe(2);
    expect(tables.work_orders[1]).toMatchObject({ incident_id: null });
    await page.getByRole("tab", { name: "Склад", exact: true }).click();
    await page.getByRole("tab", { name: "Сервизни задачи" }).click();
    await expect(field(page, "Заглавие на задачата")).toHaveValue("");
  });
  test("from a notice", async ({ page }) => {
    const { tables, workspace, assetId } = await mockMaintenance(page);
    tables.maintenance_notifications.push({
      id: crypto.randomUUID(),
      workspace_id: workspace,
      asset_id: assetId,
      title: "Предстояща профилактика",
      category: "service",
      priority: "medium",
      created_at: "2026-12-20T08:00:00Z",
    });
    await page.getByRole("button", { name: "Обнови", exact: true }).click();
    await openNotices(page);
    await page.getByRole("button", { name: "Създай профилактика" }).click();
    await expect(field(page, "Заглавие на задачата")).toHaveValue(
      "Планирана профилактика",
    );
    await saveTwice(page, tables.work_orders);
    await page.goBack();
    await page.goForward();
    await expect(page.getByRole("button", { name: /#1 · Планирана/ })).toBeVisible();
    await expect(field(page, "Заглавие на задачата")).toHaveValue("");
  });
});
test.describe("the bell", () => {
  async function ring(page: Page, titles: string[]) {
    const store = await mockMaintenance(page);
    titles.forEach((title, i) =>
      store.tables.maintenance_notifications.push({
        id: crypto.randomUUID(),
        workspace_id: store.workspace,
        asset_id: store.assetId,
        title,
        category: "service",
        priority: "high",
        created_at: `2026-12-${20 - i}T08:00:00Z`,
      }),
    );
    await page.goto("/#overview");
    await page.reload();
    return {
      ...store,
      button: page.getByRole("button", { name: /^Сервизни известия/ }),
      popup: page.getByRole("dialog", { name: "Сервизни известия" }),
    };
  }
  test("shows the notices in place and marks one as read", async ({ page }) => {
    const { button, popup, tables } = await ring(page, ["Смяна на филтър", "Нисък запас"]);
    await expect(button).toHaveAccessibleName("Сервизни известия, 2 непрочетени");
    await button.click();
    await expect(popup.getByRole("listitem")).toHaveCount(2);
    await expect(page).toHaveURL(/#overview$/);
    await popup.getByRole("button", { name: "Маркирай като прочетено: Смяна на филтър" }).click();
    await expect(button).toHaveAccessibleName("Сервизни известия, 1 непрочетени");
    await expect(popup.getByRole("button", { name: /^Маркирай като прочетено/ })).toHaveCount(1);
    expect(tables.notification_reads).toHaveLength(1);
    await expect(popup).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(popup).toHaveCount(0);
    await expect(button).toBeFocused();
    await button.click();
    await expect(popup.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("heading", { level: 1 }).first().click();
    await expect(popup).toHaveCount(0);
  });
  test("the open section learns what was read from the bell", async ({ page }) => {
    const { button, popup } = await ring(page, ["Смяна на филтър"]);
    await openNotices(page);
    const section = page.locator(".am-notice");
    await expect(section).toHaveCount(1);
    await expect(section).not.toHaveClass(/read/);
    await button.click();
    await popup.getByRole("button", { name: /^Маркирай като прочетено/ }).click();
    await expect(section).toHaveClass(/read/);
  });
  test("says when nothing came, and when it could not ask", async ({ page }) => {
    const { button, popup } = await ring(page, []);
    await button.click();
    await expect(popup.getByText("Няма известия.")).toBeVisible();
    await button.click();
    await expect(popup).toHaveCount(0);
    await page.route("**/rest/v1/maintenance_notifications*", (r) =>
      r.fulfill({ status: 500, json: { message: "no" } }),
    );
    await page.reload();
    await button.click();
    await expect(popup.getByText("Известията не се заредиха. Опитайте отново.")).toBeVisible();
    await expect(popup.getByText("Няма известия.")).toHaveCount(0);
  });
  test("the window fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const { button, popup } = await ring(page, Array.from({ length: 12 }, (_, i) => `Дълго заглавие на известие номер ${i} за машина`));
    await button.click();
    await expect(popup.getByRole("listitem")).toHaveCount(12);
    await expect
      .poll(async () => {
        const box = (await popup.boundingBox())!;
        return box.x >= 0 && box.x + box.width <= 360 && box.y + box.height <= 740;
      })
      .toBe(true);
  });
});
test.describe("a new notice pops up", () => {
  type Store = Awaited<ReturnType<typeof mockMaintenance>>;
  const notice = (store: Store, category: string, title: string, minutesAgo = 0, incident = "") =>
    store.tables.maintenance_notifications.push({
      id: crypto.randomUUID(),
      dedup_key: `${category}:${incident}`,
      workspace_id: store.workspace,
      asset_id: store.assetId,
      title,
      category,
      priority: "high",
      created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    });
  /** The row and the notice, as the server's trigger leaves them. */
  const breakdown = (store: Store, description: string, minutesAgo = 0) => {
    const id = crypto.randomUUID();
    store.tables.asset_incidents.push({
      id, workspace_id: store.workspace, asset_id: store.assetId, code: "E7", description, symptoms: "", severity: "high", notes: "",
      occurred_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    });
    notice(store, "incident", `Авария: Тестова машина · ${description}`, minutesAgo, id);
  };
  const popup = (page: Page) => page.locator(".notice-popup");
  const look = (page: Page) =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  test("a colleague's breakdown shows on any page and leads to it", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const store = await mockMaintenance(page, "operator");
    await page.goto("/#overview");
    await expect(page.getByRole("button", { name: /^Сервизни известия/ })).toBeVisible();
    await look(page);
    await expect(popup(page)).toHaveCount(0);
    breakdown(store, "Спря лентата");
    await look(page);
    const alert = page.getByRole("alert").filter({ hasText: "Авария: Тестова машина" });
    await expect(alert).toContainText("Спря лентата");
    await expect
      .poll(async () => {
        const box = (await alert.boundingBox())!;
        return box.x >= 0 && box.x + box.width <= 360;
      })
      .toBe(true);
    await alert.getByRole("button", { name: "Виж аварията" }).click();
    await expect(page).toHaveURL(/tab=incidents/);
    await expect(popup(page)).toHaveCount(0);
    await expect(page.locator("#incident-review")).toContainText("Спря лентата");
    await expect(page.locator("#incident-review")).toBeInViewport();
    expect(store.tables.notification_reads).toHaveLength(1);
    await look(page);
    await expect(popup(page)).toHaveCount(0);
  });
  test("on opening only recent unanswered breakdowns pop up, and an answer lasts", async ({ page }) => {
    const store = await mockMaintenance(page);
    notice(store, "service", "Смяна на филтър", 5);
    notice(store, "incident", "Авария: Тестова машина · Стара", 60 * 30);
    notice(store, "incident", "Авария: Тестова машина · Прясна", 60);
    await page.reload();
    await expect(popup(page)).toContainText("Прясна");
    await expect(popup(page).getByRole("button", { name: /извести/ })).toHaveCount(0);
    await popup(page).getByRole("button", { name: "Разбрах" }).click();
    await expect(popup(page)).toHaveCount(0);
    await expect.poll(() => store.tables.notification_reads.length).toBe(1);
    await page.reload();
    await expect(page.getByRole("button", { name: "Сервизни известия, 2 непрочетени" })).toBeVisible();
    await expect(popup(page)).toHaveCount(0);
  });
  test("the bell's open list is not covered by the breakdown that popped up", async ({ page }) => {
    const store = await mockMaintenance(page);
    await look(page);
    breakdown(store, "Спря лентата");
    await look(page);
    await expect(popup(page)).toBeVisible();
    const bell = page.getByRole("button", { name: /^Сервизни известия/ });
    await bell.click();
    const list = page.getByRole("dialog", { name: "Сервизни известия" });
    await expect(list).toContainText("Спря лентата");
    await expect(popup(page)).toHaveCount(0);
    // Closed without an answer, the breakdown is back.
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(popup(page)).toContainText("Спря лентата");
  });
  test("each notice opens its own breakdown, once, and never takes the keyboard from the form", async ({ page }) => {
    const store = await mockMaintenance(page);
    await look(page);
    breakdown(store, "Първа повреда", 10);
    breakdown(store, "Втора повреда", 5);
    await look(page);
    const review = page.locator("#incident-review");
    await expect(popup(page)).toContainText("Втора повреда");
    await popup(page).getByRole("button", { name: "Разбрах" }).click();
    await expect(popup(page)).toContainText("Първа повреда");
    await popup(page).getByRole("button", { name: "Виж аварията" }).click();
    await expect(review.locator(".am-record").first()).toContainText("Първа повреда");
    await expect(review).toBeFocused();
    const description = field(page, "Описание на аварията");
    await description.fill("Пиша");
    breakdown(store, "Трета повреда");
    await look(page);
    await expect(popup(page)).toContainText("Трета повреда");
    await expect(review.getByRole("option", { name: /Трета повреда/ })).toHaveCount(1);
    await expect(description).toBeFocused();
    await expect(review.locator(".am-record").first()).toContainText("Първа повреда");
  });
  for (const design of ["onyx", "command"])
    test(`the pop-up lies over the page and stays when it scrolls (${design})`, async ({ page }) => {
      const store = await mockMaintenance(page);
      await page.evaluate((design) => {
        document.documentElement.dataset.design = design;
        document.documentElement.classList.remove("lite-motion");
      }, design);
      await look(page);
      breakdown(store, "Спря лентата");
      await look(page);
      await expect(popup(page)).toBeVisible();
      await page.evaluate(() => {
        // Like the training coach, which covers the top bar.
        document.body.insertAdjacentHTML(
          "beforeend",
          '<div style="height:3000px"></div><div style="position:fixed;inset:0;z-index:70"></div>',
        );
        window.scrollTo({ top: 600, behavior: "instant" });
      });
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
      expect((await popup(page).boundingBox())!.y).toBeGreaterThan(0);
      // Polled: nothing on the page can be hit until the section's opening transition ends.
      await expect
        .poll(() =>
          popup(page).evaluate((el) => {
            const box = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + 20));
          }),
        )
        .toBe(true);
    });
  test("a breakdown waits for an answer; anything else leaves unread", async ({ page }) => {
    await page.clock.install();
    const store = await mockMaintenance(page);
    await expect(page.getByRole("tab", { name: "Календар", exact: true })).toBeVisible();
    await look(page);
    notice(store, "stock", "Нисък запас");
    notice(store, "incident", "Авария: Тестова машина · Шум");
    // Nobody presses anything: the app asks by itself.
    await page.clock.runFor(16_000);
    await expect(popup(page)).toContainText("Шум");
    await expect(popup(page).getByRole("button", { name: "+1 известие" })).toBeVisible();
    await page.clock.runFor(60_000);
    await expect(popup(page)).toContainText("Шум");
    await popup(page).getByRole("button", { name: "Разбрах" }).click();
    await page.clock.runFor(1_000);
    await expect(popup(page)).toContainText("Нисък запас");
    await page.mouse.move(5, 5);
    await page.clock.runFor(9_000);
    await expect(popup(page)).toHaveCount(0);
    expect(store.tables.notification_reads).toHaveLength(1);
  });
});
test.describe("an action reads again only what it changed", () => {
  test("a new task asks for two lists, not for all of them", async ({ page }) => {
    const { tables } = await mockMaintenance(page);
    await page.getByRole("tab", { name: "Сервизни задачи" }).click();
    await field(page, "Заглавие на задачата").fill("Проверка");
    const asked: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/rest/v1/")) asked.push(new URL(r.url()).pathname.split("/").pop()!);
    });
    await saveTask(page);
    await expect(page.getByRole("button", { name: /#1 · Проверка/ })).toBeVisible();
    expect(tables.work_orders).toHaveLength(1);
    expect(asked.sort()).toEqual(["part_reservations", "save_work_order", "work_orders"]);
  });
  test("a saved task stays saved when the lists do not answer", async ({ page }) => {
    const { tables, calls } = await mockMaintenance(page);
    await page.getByRole("tab", { name: "Сервизни задачи" }).click();
    await page.route("**/rest/v1/work_orders*", (r) => r.fulfill({ status: 500, json: { message: "no" } }));
    await field(page, "Заглавие на задачата").fill("Проверка");
    await saveTask(page);
    await expect(page.getByText("Записът е приет, но списъците не се обновиха.")).toBeVisible();
    // An empty form: pressing again cannot send the same task a second time.
    await expect(field(page, "Заглавие на задачата")).toHaveValue("");
    await saveTask(page);
    expect(calls).toEqual(["save_work_order"]);
    await page.unroute("**/rest/v1/work_orders*");
    await page.getByRole("button", { name: "Обнови", exact: true }).click();
    await expect(page.getByRole("button", { name: /#1 · Проверка/ })).toBeVisible();
    await expect(page.getByText("Записът е приет, но списъците не се обновиха.")).toHaveCount(0);
    expect(tables.work_orders).toHaveLength(1);
  });
  test("two actions at once both reach the page", async ({ page }) => {
    await mockMaintenance(page);
    await page.getByRole("tab", { name: "Сервизни задачи" }).click();
    let arrive = () => {};
    const held = new Promise<void>((resolve) => (arrive = resolve));
    await page.route("**/rest/v1/work_orders*", async (r) => {
      await held;
      await r.fallback();
    });
    await field(page, "Заглавие на задачата").fill("Проверка");
    const asked = page.waitForRequest("**/rest/v1/work_orders*");
    await saveTask(page);
    await asked;
    await page.getByRole("tab", { name: "Склад", exact: true }).click();
    await field(page, "Наименование на частта").fill("Лагер");
    await field(page, "Каталожен номер").fill("P-1");
    await field(page, "Минимална наличност").fill("2");
    await page.getByRole("button", { name: "Запази резервната част", exact: true }).click();
    await expect(field(page, "Част за движение").getByRole("option", { name: /Лагер/ })).toHaveCount(1);
    arrive();
    await page.getByRole("tab", { name: "Сервизни задачи" }).click();
    await expect(page.getByRole("button", { name: /#1 · Проверка/ })).toBeVisible();
  });
});

test("a page that no longer exists after a new version says so and keeps the menu", async ({ page }) => {
  await mockMaintenance(page, "editor");
  await page.route(/assets\/MaintenancePage-.*\.js/, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/?old#overview");
  await page.getByRole("navigation", { name: "Основна навигация" }).getByRole("button", { name: "Сервиз" }).click();
  await expect(page.getByRole("heading", { name: "Страницата не се зареди" })).toBeVisible();
  await expect(page.locator(".topbar")).toBeVisible();
  await page.unroute(/assets\/MaintenancePage-.*\.js/);
  await page.getByRole("button", { name: "Презареди", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Сервиз." })).toBeVisible();
});
