import { test, expect } from "@playwright/test";
import { mockMaintenance } from "./maintenance-fixture";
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
    await page
      .getByLabel("Изглед на календара", { exact: true })
      .selectOption("week");
    await expect(page.locator(".am-calendar>section")).toHaveCount(7);
    await page
      .getByLabel("Изглед на календара", { exact: true })
      .selectOption("day");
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
