import { readFileSync } from "node:fs";
import { mockMaintenance } from "./maintenance-fixture";
import { test, expect } from "@playwright/test";
import { mockOperator, workspaceIds, openSettings } from "./fixtures";
test("3D shares simulator state and camera controls work without resetting the run", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#simulator");
  await page.getByRole("button", { name: "3D", exact: true }).click();
  // The first picture is drawn without a graphics card here: slow on a busy computer.
  await expect(
    page.getByLabel("Интерактивна 3D фабрика", { exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await page.getByLabel("Завъртане на 3D изгледа", { exact: true }).fill("60");
  await expect(page.locator(".scene3d-world")).toHaveAttribute(
    "style",
    /rotateZ\(60deg\)/,
  );
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Пауза", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Пауза", exact: true }).click();
  const clock = await page.locator(".clock strong").innerText();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByRole("button", { name: "3D", exact: true }).click();
  await expect(page.locator(".clock strong")).toHaveText(clock);
  await page.screenshot({
    path: test.info().outputPath("factory-3d.png"),
    fullPage: true,
    animations: "disabled",
  });
});
test("English switches navigation and simulator controls, persists and can return to Bulgarian", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await page
    .getByLabel("Език на интерфейса", { exact: true })
    .selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Factory simulator", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Factory simulator", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Factory in motion." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByLabel("Interface language", { exact: true })
    .selectOption("bg");
  await expect(
    page.getByRole("button", { name: "Сервиз", exact: true }),
  ).toBeVisible();
});
test("historical replay uses recorded events and advanced search runs in a worker", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#analytics");
  await expect(
    page.getByRole("heading", {
      name: "Историческо възпроизвеждане",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Пусни историята", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Пауза", exact: true }),
  ).toBeVisible();
  // The line moves by itself, and an unplanned stop is drawn in a colour of its own.
  const line = page.locator(".replay-timeline i").first();
  const from = await line.evaluate((e) => parseFloat((e as HTMLElement).style.left));
  await expect
    .poll(() => line.evaluate((e) => parseFloat((e as HTMLElement).style.left)))
    .toBeGreaterThan(from);
  const stop = page.locator(".replay-timeline span.unplanned").first();
  expect(await stop.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(
    "rgba(0, 0, 0, 0)",
  );
  // At the end the history stops, and starts over with the next press.
  await page.getByLabel("Скорост на възпроизвеждане").selectOption("60");
  await page.getByLabel("Момент от историята").press("End");
  const play = page.getByRole("button", { name: "Пусни историята", exact: true });
  await expect(play).toBeEnabled();
  await play.click();
  await expect(page.getByRole("button", { name: "Пауза", exact: true })).toBeVisible();
  await page.goto("/#scenarios");
  for (const label of [
    "Инвестиционен бюджет",
    "Цена на една промяна на капацитет",
    "Цена на една промяна на ремонт",
  ])
    await page.getByLabel(label, { exact: true }).fill("0");
  await page
    .getByRole("button", { name: "Сравни комбинациите", exact: true })
    .click();
  await expect(page.getByText(/79 варианта · 3 повторения/)).toBeVisible({
    timeout: 30000,
  });
  // The best stands out, and the long list waits for a press.
  const ranked = page.locator("section", { hasText: "Разширено търсене на подобрения" }).last().locator("tbody tr");
  await expect(ranked).toHaveCount(10);
  await expect(ranked.first()).toHaveClass("best");
  await page.getByRole("button", { name: "Покажи всички", exact: true }).click();
  await expect.poll(() => ranked.count()).toBeGreaterThan(10);
  // The ranking says so when the settings are no longer the ones it was made for.
  const older = page.getByText(/Класацията е за настройките преди последната промяна/);
  await expect(older).toHaveCount(0);
  // Ranked by lost time: a phone shows that number, and the best has less of it than the base.
  await page.getByLabel("Цел на разширеното търсене").selectOption("downtime");
  await page.getByRole("button", { name: "Сравни комбинациите", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.search-table[data-column="7"]')).toBeVisible({ timeout: 30000 });
  await expect(ranked.first()).toHaveClass("best");
  await expect(ranked.first().locator("td:visible")).toHaveCount(3);
  const best = ranked.first().locator("td").nth(6);
  await expect(best).toHaveText(/ -\d/);
  // The aim chosen after the run does not change what the ranking shows.
  await page.getByLabel("Цел на разширеното търсене").selectOption("output");
  await expect(best).toBeVisible();
  await page.getByRole("button", { name: "Зареди", exact: true }).last().click();
  await expect(older).toBeVisible();
});

// A single file can only be activated when the factory already has its own set.
const lumosFiles = Object.fromEntries(
  (["before", "after"] as const).flatMap((period) =>
    (["OEE", "Downtime"] as const).map((kind) => {
      const name = `LumosAuto_${kind}_SYNTHETIC_${period}.csv`;
      const text = readFileSync(
        new URL(`../../public/data/lumos-led/${name}`, import.meta.url),
        "utf8",
      );
      return [
        `${period}${kind === "OEE" ? "Oee" : "Downtime"}`,
        { name, text },
      ];
    }),
  ),
);
test("analysis answers what changed between two periods, and says when there is one", async ({
  page,
}) => {
  await mockMaintenance(page, "administrator", lumosFiles);
  await page.goto("/#analytics");
  // The later shifts are all alike: none is singled out. The earlier ones have a weakest.
  await expect(page.locator(".summary-verdict")).toBeVisible();
  await expect(page.locator(".trend-low")).toHaveCount(0);
  await page.getByLabel("Избор на набор").getByRole("button").first().click();
  await expect(page.locator(".trend-low")).toHaveCount(1);
  await expect(page.locator(".trend-low-note")).toContainText(/Най-слаба смяна.*69,9%/);
  await expect(page.locator(".summary-verdict")).toContainText(/ефективност.*п\.п\./);
  const table = page.locator("table.compare-table").first();
  await expect(table.locator("th")).toHaveCount(4);
  await expect(table.locator("tr").nth(5).locator("td").last()).toHaveText(/^[+-]\d/);
  // On a phone the difference is still on the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  const box = (await table.locator("th").last().boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

test("analysis with one period offers the shifts instead of an empty half", async ({
  page,
}) => {
  const { beforeOee, beforeDowntime } = lumosFiles as Record<string, { name: string; text: string }>;
  await mockMaintenance(page, "administrator", { beforeOee, beforeDowntime });
  await page.goto("/#analytics");
  await expect(page.getByText(/Още няма с какво да се сравни/)).toBeVisible();
  await expect(page.locator("table.compare-table").first().locator("th")).toHaveCount(2);
  await page.getByRole("button", { name: "Към смените", exact: true }).click();
  await expect(page).toHaveURL(/#data/);
});

test("admin activates a validated CSV, archives the previous bundle and restores it", async ({
  page,
}) => {
  await mockMaintenance(page, "administrator", lumosFiles);
  await page.goto("/#data");
  await expect(page.locator(".business-context")).toContainText("Lumos Auto");
  await expect(
    page.getByRole("heading", { name: "Активни данни и версии", exact: true }),
  ).toBeVisible();
  const csv = readFileSync(
    new URL(
      "../../public/data/lumos-led/LumosAuto_OEE_SYNTHETIC_before.csv",
      import.meta.url,
    ),
  );
  await page.getByRole("button", { name: "CSV файлове: проверка, произход и история" }).click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "activated.csv",
      mimeType: "text/csv",
      buffer: csv,
    });
  await expect(
    page.getByRole("button", {
      name: "Активирай проверения файл",
      exact: true,
    }),
  ).toBeVisible();
  page.on("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Активирай проверения файл", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Активни данни и версии", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Архив на версиите/ }).click();
  await expect(
    page.getByText("activated.csv", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Активирай версията", exact: true }),
  ).toHaveCount(2);
  const versions = page
    .locator(".am-record")
    .filter({
      has: page.getByRole("button", {
        name: "Активирай версията",
        exact: true,
      }),
    });
  await versions
    .filter({ hasText: "Предишен активен набор" })
    .getByRole("button", { name: "Активирай версията", exact: true })
    .click();
  // The set that was active is already in the archive, so only the restored
  // one is added.
  await expect(
    page.getByRole("button", { name: "Активирай версията", exact: true }),
  ).toHaveCount(3);
});

test("archived cloud import is factory-scoped and restored as a derived CSV for activation", async ({
  page,
}) => {
  await mockMaintenance(page, "administrator", lumosFiles);
  await page.route("**/rest/v1/datasets*", async (route) => {
    expect(
      new URL(route.request().url()).searchParams.get(
        "quality_report->>factoryProfileId",
      ),
    ).toBe("eq.lumos-led");
    await route.fulfill({
      json: [
        {
          id: "00000000-0000-4000-d000-000000000001",
          name: "Archived synthetic shift",
          kind: "oee",
          created_at: "2026-11-25",
          quality_report: {
            factoryProfileId: "lumos-led",
            factoryIds: ["lumos-led"],
            sourceKind: "synthetic",
          },
        },
      ],
    });
  });
  await page.route("**/rest/v1/production_shifts*", (route) =>
    route.fulfill({
      json: [
        {
          source_row: 7,
          shift_date: "2026-09-01",
          oee: 0.72,
          availability: 0.8,
          performance: 1.1,
          quality: 0.9,
          good_seconds: 100,
          slow_seconds: 20,
          planned_seconds: 150,
          ideal_quantity: 100,
          planned_stop_seconds: 10,
          unplanned_stop_seconds: 20,
          good_quantity: 99,
          total_quantity: 110,
        },
      ],
    }),
  );
  await page.goto("/#data");
  await expect(page.locator(".business-context")).toContainText("Lumos Auto");
  await page.getByRole("button", { name: "CSV файлове: проверка, произход и история" }).click();
  await page
    .getByRole("button", { name: "Зареди от базата", exact: true })
    .click();
  await expect(page.getByText("Последните импорти:")).toBeVisible();
  await page
    .getByRole("button", { name: "Зареди за активиране", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Активирай проверения файл",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText(/Възстановеният CSV е производен/)).toBeVisible();
  // What the press opened stands above the button: the page goes there.
  await expect(page.getByRole("heading", { name: /^Преглед · restored-/ })).toBeInViewport();
});
test("factory summary downloads a standalone printable report with provenance", async ({
  page,
}) => {
  await mockMaintenance(page, "operator");
  await page.goto("/#overview");
  await expect(page.locator(".business-context")).toContainText("Lumos Auto");
  await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Обобщен отчет", exact: true })
    .click();
  const report = await pending;
  expect(report.suggestedFilename()).toBe("factorymind-report-lumos-led.html");
  const file = await report.path();
  expect(file).toBeTruthy();
  const html = readFileSync(file!, "utf8");
  expect(html).toContain("Синтетични демонстрационни данни");
  expect(html).toContain("window.print()");
  expect(html).not.toContain("service_role");
});

test("personal experiment persists configuration and result and reloads its history", async ({
  page,
}) => {
  await mockMaintenance(page, "operator");
  let scenario: Record<string, unknown> | undefined,
    result: Record<string, unknown> | undefined;
  await page.route("**/rest/v1/simulation_scenarios*", async (route) => {
    if (route.request().method() === "POST") {
      scenario = {
        ...route.request().postDataJSON(),
        id: "00000000-0000-4000-e000-000000000001",
        created_at: "2026-11-25T12:00:00Z",
      };
      await route.fulfill({ json: scenario });
    } else await route.fulfill({ json: scenario ? [scenario] : [] });
  });
  await page.route("**/rest/v1/simulation_results*", async (route) => {
    if (route.request().method() === "POST") {
      result = {
        ...route.request().postDataJSON(),
        id: "00000000-0000-4000-e000-000000000002",
        created_at: "2026-11-25T12:00:00Z",
      };
      await route.fulfill({ json: null });
    } else await route.fulfill({ json: result ? [result] : [] });
  });
  await page.goto("/#simulator");
  await expect(page.locator(".business-context")).toContainText("Lumos Auto");
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  await expect
    .poll(() => page.locator(".clock strong").innerText())
    .not.toBe("00:00");
  await page.getByRole("button", { name: "Пауза", exact: true }).click();
  await page
    .getByLabel("Име на експеримента", { exact: true })
    .fill("Persisted experiment");
  await page
    .getByRole("button", { name: "Запази резултата", exact: true })
    .click();
  await expect(
    page.getByText("Persisted experiment", { exact: true }),
  ).toBeVisible();
  expect(scenario?.owner_id).toBe("00000000-0000-4000-a000-000000000099");
  expect((result?.result as { factoryId: string }).factoryId).toBe("lumos-led");
  await page.reload();
  await page
    .getByRole("button", { name: "Зареди историята", exact: true })
    .click();
  await expect(
    page.getByText("Persisted experiment", { exact: true }),
  ).toBeVisible();
});

test("simulated incident pauses the clock, explains states and resumes repair", async ({
  page,
}) => {
  await mockOperator(page);
  await page.goto("/#simulator");
  await page
    .getByRole("button", { name: "Случайни начални стойности", exact: true })
    .click();
  await page.getByRole("button", { name: "Блокирана", exact: true }).click();
  await expect(page.getByText(/Изходният буфер е пълен/).first()).toBeVisible();
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  await page
    .getByRole("button", { name: "Авария", exact: true })
    .last()
    .click();
  const alert = page.getByRole("dialog", { name: /^Авария: / });
  await expect(alert).toContainText("Симулацията е на пауза.");
  await expect(alert).toContainText("Какво се случи");
  const clock = await page.locator(".clock strong").innerText();
  await page.waitForTimeout(400);
  await expect(page.locator(".clock strong")).toHaveText(clock);
  await alert
    .getByRole("button", { name: "Продължи симулацията", exact: true })
    .click();
  await expect(alert).toHaveCount(0);
  await expect
    .poll(() => page.locator(".clock strong").innerText())
    .not.toBe(clock);
});
test("appearance is personal to the account and survives reload", async ({
  page,
}) => {
  await mockOperator(page);
  await page.goto("/#settings");
  await openSettings(page, "themes");
  await page.getByRole("button", { name: /Студио Виолетов/ }).click();
  await page.getByRole("button", { name: "Светла", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "studio");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "studio");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(
    await page.evaluate(
      (workspace) =>
        localStorage.getItem(
          `factorymind.design.00000000-0000-4000-a000-000000000099.${workspace}`,
        ),
      workspaceIds["heavy-clay"],
    ),
  ).toBe("studio");
});

test("custom palette applies, persists and rejects unreadable text", async ({
  page,
}) => {
  await mockOperator(page);
  await page.goto("/#settings");
  await openSettings(page, "themes");
  await page.getByRole("button", { name: /Собствена тема Ваш/ }).click();
  const colors = {
    "Фон на страницата": "#101c22",
    "Цвят на картите": "#19303c",
    "Фон на менюто": "#14232c",
    "Цвят на текста": "#f3f7fa",
    "Акцент и бутони": "#8ddbec",
  };
  for (const [label, color] of Object.entries(colors))
    await page.getByLabel(label, { exact: true }).fill(color);
  await page
    .getByRole("button", { name: "Приложи моята тема", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "custom");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "custom");
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--bg")
          .trim(),
      ),
    )
    .toBe("#101c22");
  await openSettings(page, "themes");
  await page.getByLabel("Цвят на текста", { exact: true }).fill("#101c22");
  await expect(
    page.getByRole("button", { name: "Приложи моята тема", exact: true }),
  ).toBeDisabled();
  await page.screenshot({
    path: test.info().outputPath("personal-palette.png"),
    fullPage: true,
    animations: "disabled",
  });
});
test("finished simulation opens an accessible analysis with calculated results and can reopen", async ({
  page,
}) => {
  await mockOperator(page);
  await page.goto("/#scenarios");
  await page.getByLabel("Планирано време", { exact: true }).fill("1");
  await page.getByRole("button", { name: "В симулатора", exact: true }).click();
  const autoPause = page.getByRole("switch", {
    name: "Пауза при авария",
    exact: true,
  });
  await autoPause.click();
  await expect(autoPause).toHaveAttribute("aria-checked", "false");
  await page
    .getByLabel("Скорост на симулацията", { exact: true })
    .selectOption("300");
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Анализ на завършената симулация",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Какво се случи", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText(/Материалният баланс е спазен/)).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Изтегли анализа", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: test.info().outputPath("finished-simulation-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await dialog.evaluate((el) => el.getBoundingClientRect().width),
  ).toBeLessThan(390);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Анализ на симулацията", exact: true })
    .click();
  await expect(dialog).toBeVisible();
});
test("reduced motion disables click bursts; normal motion keeps the burst for main actions only", async ({
  page,
}) => {
  await mockOperator(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#settings");
  await openSettings(page, "themes");
  await page.getByRole("button", { name: /Гора Изумруден/ }).click();
  expect(await page.locator(".interaction-ring").count()).toBe(0);
  await expect(page.locator("html")).toHaveAttribute("data-design", "forest");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // The test browser draws without a graphics card, which turns on light motion.
  await page.evaluate(() =>
    localStorage.setItem("factorymind.lite-motion.v1", "off"),
  );
  await page.reload();
  await openSettings(page, "themes");
  await page.getByRole("button", { name: /Рубин Дълбоко/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "ruby");
  expect(await page.locator(".interaction-ring").count()).toBe(0);
  await page
    .locator(".button.primary")
    .first()
    .dispatchEvent("pointerdown", { clientX: 20, clientY: 20 });
  await expect(page.locator(".interaction-ring")).toHaveCount(1);
  await expect(page.locator(".interaction-ring")).toHaveCount(0, {
    timeout: 3000,
  });
});

test("methodology works out the results with the factory's own numbers", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.goto("/#methodology");
  const ratio = page.locator(".ratio").filter({ hasText: "Качество" });
  await expect(ratio).toBeVisible();
  const [good, total] = (await ratio.locator("dd > span").allTextContents()).map((t) => Number(t.replace(/\D/g, "")));
  const shown = Number((await ratio.locator("strong").textContent())!.replace("%", "").replace(",", "."));
  expect((good / total) * 100).toBeCloseTo(shown, 0);
  // The filled part of the line is that same share.
  await expect
    .poll(() => ratio.locator("i").evaluate((e) => new DOMMatrix(getComputedStyle(e, "::before").transform).a))
    .toBeCloseTo(good / total, 3);
  // What holds only for the demonstrations is not said about other factories.
  await expect(page.locator("main")).not.toContainText("LED пример");
  await expect(page.locator("main")).not.toContainText("четирите файла");
});
