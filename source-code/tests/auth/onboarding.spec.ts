import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { companies, mockOperator, openSettings } from "./fixtures";
for (const mobile of [false, true])
  test.describe(mobile ? "mobile onboarding" : "desktop onboarding", () => {
    test.use({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 1000 },
    });
    test("guided cloud factory creation, active analytics and persistence (mocked Auth/API)", async ({
      page,
    }) => {
      await mockOperator(page, "administrator");
      let created: Record<string, unknown> | null = null;
      await page.route("**/rest/v1/rpc/create_business", async (route) => {
        created = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          json: "00000000-0000-4000-a000-000000000020",
        });
      });
      await page.route("**/rest/v1/business_workspaces*", (route) =>
        companies(route, created
            ? [
                {
                  id: "00000000-0000-4000-a000-000000000020",
                  profile: created.p_profile,
                  csv_files: created.p_csv_files,
                  revision: 1,
                },
              ]
            : []),
      );
      await page.route("**/rest/v1/rpc/my_business_access", (route) =>
        route.fulfill({
          status: 200,
          json: [
            {
              workspace_id: "00000000-0000-4000-a000-000000000020",
              role: "administrator",
            },
          ],
        }),
      );
      const toggle = page.getByRole("button", { name: "Отвори менюто" });
      if (await toggle.isVisible()) await toggle.click();
      await page
        .getByRole("button", { name: "Нова фабрика", exact: true })
        .click();
      const wizard = page.getByRole("dialog");
      await expect(wizard).toBeVisible();
      await wizard.getByRole("button", { name: /Хартиени опаковки/ }).click();
      await wizard.screenshot({
        path: test.info().outputPath("new-factory.png"),
        animations: "disabled",
      });
      await wizard
        .getByRole("button", { name: "Продължи", exact: true })
        .click();
      await wizard
        .getByLabel("Име на новата фабрика", { exact: true })
        .fill("Зелена опаковка");
      await wizard
        .getByRole("button", { name: "Продължи", exact: true })
        .click();
      await wizard
        .getByRole("button", { name: "Продължи", exact: true })
        .click();
      await expect(
        wizard.getByRole("heading", {
          name: "Подредете вашия процес.",
          exact: true,
        }),
      ).toBeVisible();
      await wizard.getByRole("button", { name: /U-образна линия/ }).click();
      await wizard
        .getByRole("button", { name: "Продължи", exact: true })
        .click();
      await expect(
        wizard.getByRole("button", { name: "Създай фабриката", exact: true }),
      ).toBeDisabled();
      await wizard.getByRole("checkbox").check();
      await wizard
        .getByRole("button", { name: "Създай фабриката", exact: true })
        .click();
      await expect(wizard).not.toBeVisible();
      await expect(page.locator(".business-context")).toContainText(
        "Зелена опаковка",
      );
      await expect(
        page.getByText("20 смени", { exact: false }).first(),
      ).toBeVisible();
      await page.reload();
      await expect(page.locator(".business-context")).toContainText(
        "Зелена опаковка",
      );
      expect(created).not.toBeNull();
      expect(
        (created!.p_profile as { sourceFactoryId: string }).sourceFactoryId,
      ).toBe("verde-pack");
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        )
        .toBeLessThanOrEqual(1);
    });
  });
test("own CSVs are activated with a genuinely empty optional comparison period (mocked API)", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.route("**/rest/v1/rpc/create_business", (route) =>
    route.fulfill({
      status: 200,
      json: "00000000-0000-4000-a000-000000000021",
    }),
  );
  await page.getByRole("button", { name: "Нова фабрика", exact: true }).click();
  const w = page.getByRole("dialog");
  await w.getByRole("button", { name: /Друго производство/ }).click();
  await w.getByRole("button", { name: "Продължи", exact: true }).click();
  await w
    .getByLabel("Име на новата фабрика", { exact: true })
    .fill("Нова независима фабрика");
  await w
    .getByLabel("Продукт на новата фабрика", { exact: true })
    .fill("Електронни модули");
  await w.getByRole("button", { name: "Продължи", exact: true }).click();
  await w.getByRole("button", { name: /Качи CSV/ }).click();
  await w.getByRole("button", { name: "Продължи", exact: true }).click();
  await expect(w.getByRole("alert")).toContainText("Липсва файл");
  await w
    .getByLabel("Производствени смени · основен период", { exact: true })
    .setInputFiles({
      name: "production.csv",
      mimeType: "text/csv",
      buffer: readFileSync(
        new URL(
          "../../public/data/lumos-led/LumosAuto_OEE_SYNTHETIC_before.csv",
          import.meta.url,
        ),
      ),
    });
  await w
    .getByLabel("Престои · основен период", { exact: true })
    .setInputFiles({
      name: "downtime.csv",
      mimeType: "text/csv",
      buffer: readFileSync(
        new URL(
          "../../public/data/lumos-led/LumosAuto_Downtime_SYNTHETIC_before.csv",
          import.meta.url,
        ),
      ),
    });
  await w.getByRole("button", { name: "Продължи", exact: true }).click();
  await expect(
    w.getByRole("heading", { name: "Подредете вашия процес.", exact: true }),
  ).toBeVisible();
  await w.getByRole("button", { name: "Продължи", exact: true }).click();
  await w.getByRole("checkbox").check();
  await w
    .getByRole("button", { name: "Създай фабриката", exact: true })
    .click();
  await expect(page.locator(".business-context")).toContainText(
    "Нова независима фабрика",
  );
  // One period only: there is nothing to choose between.
  await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
  await expect(page.getByLabel("Начална дата")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Няма втори период", exact: true }),
  ).toHaveCount(0);
});
test("operator has no new-business action and reduced motion is respected", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockOperator(page);
  await expect(
    page.getByRole("button", { name: "Нова фабрика", exact: true }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator(".panel")
        .first()
        .evaluate((el) => getComputedStyle(el).animationDuration),
    )
    .toBe("1e-06s");
});
test("cloud layout revisions, restore and team invitations stay in the active business (mocked API)", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  let profile = JSON.parse(
      readFileSync(
        new URL(
          "../../public/data/lumos-led/factory.lumos-led.json",
          import.meta.url,
        ),
        "utf8",
      ),
    ),
    revision = 1;
  const id = "00000000-0000-4000-a000-000000000030";
  let pending: { email: string; role: string }[] = [];
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [{ id, profile, csv_files: {}, revision }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({
      status: 200,
      json: [{ workspace_id: id, role: "administrator" }],
    }),
  );
  await page.route("**/rest/v1/business_invites*", (r) =>
    r.fulfill({ status: 200, json: pending }),
  );
  await page.route("**/rest/v1/rpc/save_business", async (r) => {
    const body = r.request().postDataJSON();
    expect(body.p_workspace).toBe(id);
    expect(body.p_revision).toBe(revision);
    profile = body.p_profile;
    revision++;
    await r.fulfill({ status: 200, json: revision });
  });
  await page.route("**/rest/v1/rpc/add_business_member", async (r) => {
    const body = r.request().postDataJSON();
    expect(body.p_workspace).toBe(id);
    pending = [{ email: body.p_email, role: body.p_role }];
    await r.fulfill({ status: 200, json: "pending_registration" });
  });
  await page.reload();
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }),
  ).toHaveValue("lumos-led");
  await openSettings(page, "line");
  await page
    .locator("#factory-layout")
    .getByRole("button", { name: /Вертикална линия/ })
    .click();
  await page
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await expect.poll(() => revision).toBe(2);
  await page.reload();
  await openSettings(page, "line");
  await expect(
    page.getByRole("button", { name: /Вертикална линия/ }),
  ).toHaveAttribute("aria-pressed", "true");
  page.once("dialog", (question) => question.accept());
  await page
    .getByRole("button", { name: "Възстанови подредбата", exact: true })
    .click();
  await expect.poll(() => revision).toBe(3);
  await expect(
    page.getByRole("button", { name: /U-образна линия/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/#team");
  await page.getByRole("button", { name: "Добави член", exact: true }).click();
  await page
    .getByLabel("Имейл на член", { exact: true })
    .fill("operator@example.invalid");
  await page.getByRole("button", { name: "Добави", exact: true }).click();
  await expect(page.locator(".invite-text")).toContainText(id);
  await page.getByRole("button", { name: "Затвори", exact: true }).click();
  await expect(page.locator(".team-circles")).toContainText(
    "operator@example.invalid",
  );
});
test("switching accounts clears the previous private factory from the UI (mocked API)", async ({
  page,
}) => {
  const original = JSON.parse(
    readFileSync(
      new URL(
        "../../public/data/lumos-led/factory.lumos-led.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  let current = "A";
  await mockOperator(page, "administrator");
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [
        {
          id: `workspace-${current}`,
          profile: { ...original, name: `Фабрика само за ${current}` },
          csv_files: {},
          revision: 1,
        },
      ]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({
      status: 200,
      json: [{ workspace_id: `workspace-${current}`, role: "administrator" }],
    }),
  );
  await page.reload();
  await expect(page.locator(".business-context")).toContainText(
    "Фабрика само за A",
  );
  await page
    .getByRole("button", { name: "Меню на профила", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Изход", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Добре дошли отново.", exact: true }),
  ).toBeVisible();
  current = "B";
  await mockOperator(
    page,
    "administrator",
    "00000000-0000-4000-a000-000000000098",
  );
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }),
  ).not.toContainText("Фабрика само за A");
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [
        {
          id: "workspace-B",
          profile: { ...original, name: "Фабрика само за B" },
          csv_files: {},
          revision: 1,
        },
      ]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({
      status: 200,
      json: [{ workspace_id: "workspace-B", role: "administrator" }],
    }),
  );
  await page.reload();
  await expect(page.locator(".business-context")).toContainText(
    "Фабрика само за B",
  );
  await expect(
    page.getByLabel("Избор на фабрика", { exact: true }),
  ).not.toContainText("Фабрика само за A");
});
