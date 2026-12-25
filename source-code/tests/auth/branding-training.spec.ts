import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { companies, mockOperator, openSettings } from "./fixtures";
import type { Role } from "../../src/lib/auth";
const workspace = "00000000-0000-4000-a000-000000000088";
async function company(page: Page, role: Role) {
  await mockOperator(page, role);
  const profile = JSON.parse(
    readFileSync(
      new URL(
        "../../public/data/lumos-led/factory.lumos-led.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [{ id: workspace, profile, csv_files: {}, revision: 1 }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({ status: 200, json: [{ workspace_id: workspace, role }] }),
  );
  await page.reload();
  await expect(page.locator(".business-context")).toContainText("Lumos Auto");
}
test("editor chooses a shared preset and uploads a real PNG; avatars restore after reload (mock API)", async ({
  page,
}) => {
  await company(page, "editor");
  let logo: unknown = { kind: "preset", value: "bulb" };
  let writes = 0;
  await page.route("**/rest/v1/business_branding*", (r) =>
    r.fulfill({ status: 200, json: { logo } }),
  );
  await page.route("**/rest/v1/rpc/set_business_logo", async (r) => {
    const body = r.request().postDataJSON();
    expect(body.p_workspace).toBe(workspace);
    logo = body.p_logo;
    writes++;
    await r.fulfill({ status: 200, json: null });
  });
  await page.reload();
  await openSettings(page, "factory");
  const panel = page.locator("#business-branding");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Роботчо", exact: true }).click();
  await panel
    .getByRole("button", { name: "Запази логото", exact: true })
    .click();
  await expect.poll(() => writes).toBe(1);
  expect(logo).toEqual({ kind: "preset", value: "robot" });
  await page.reload();
  await openSettings(page, "factory");
  await expect(
    page
      .locator("#business-branding")
      .getByRole("button", { name: "Роботчо", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(0, 0, 32, 32);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await panel
    .getByLabel("Качи фирмено лого", { exact: true })
    .setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await expect(panel.locator(".branding-intro img")).toBeVisible();
  await panel
    .getByRole("button", { name: "Запази логото", exact: true })
    .click();
  await expect.poll(() => writes).toBe(2);
  await expect(page.locator(".user-card img")).toBeVisible();
  await expect(page.locator(".profile-trigger img")).toBeVisible();
  await panel
    .getByLabel("Качи фирмено лого", { exact: true })
    .setInputFiles({
      name: "bad.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<svg/>"),
    });
  await expect(panel.getByRole("alert")).toContainText("PNG, JPEG или WebP");
  expect(writes).toBe(2);
});
test("operator sees shared updates on focus but cannot change logos or access admin navigation (mock API)", async ({
  page,
}) => {
  await company(page, "operator");
  let logo = { kind: "preset", value: "robot" };
  await page.route("**/rest/v1/business_branding*", (r) =>
    r.fulfill({ status: 200, json: { logo } }),
  );
  await page.reload();
  await openSettings(page, "factory");
  const panel = page.locator("#business-branding");
  await expect(panel).toContainText("За промяна");
  await expect(panel.getByLabel("Качи фирмено лого")).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: "Запази логото" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Още", exact: true }).click();
  await expect(
    page.getByRole("navigation").getByRole("button", { name: "Сценарии", exact: true }).or(
      page.getByRole("navigation").getByRole("button", { name: /Scenario Lab/ }),
    ),
  ).toBeVisible();
  for (const name of ["Финансов анализ", "Екип"])
    await expect(
      page.getByRole("navigation").getByRole("button", { name, exact: true }),
    ).toHaveCount(0);
  logo = {
    kind: "upload",
    value:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
  };
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".user-card img")).toBeVisible();
  await page.goto("/#finance");
  await expect(
    page.getByRole("heading", {
      name: "Страницата не е достъпна за тази роля",
    }),
  ).toBeVisible();
});
for (const mobile of [false, true])
  test(`${mobile ? "mobile" : "desktop"} role-aware training can pause, resume and complete`, async ({
    page,
  }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    await mockOperator(page, "operator");
    await page.goto("/#training");
    await expect(
      page.getByRole("heading", { name: "От първи вход до първи извод." }),
    ).toBeVisible();
    await expect(page.locator(".training-lesson")).toHaveCount(11);
    await page
      .getByRole("button", { name: "Започни обучението", exact: true })
      .click();
    const coach = page.getByRole("complementary", {
      name: "Водач за обучение",
    });
    /** The place the step is about is on the screen and not under the guide's card. */
    const shown = () =>
      expect
        .poll(
          () =>
            page.evaluate(() => {
              const place = document.querySelector(".training-target")?.getBoundingClientRect(),
                card = document.querySelector(".training-coach")!.getBoundingClientRect();
              if (!place) return "no place";
              if (place.right <= 0 || place.bottom <= 0 || place.top >= innerHeight) return "off the screen";
              const under = place.top + 20 > card.top && place.left + 20 > card.left - 20;
              return under ? "under the card" : "seen";
            }),
          { message: "the place of the step", timeout: 8000 },
        )
        .toBe("seen");
    await expect(coach).toContainText("Изберете правилната фабрика");
    await expect(page).toHaveURL(/#overview$/);
    await shown();
    await coach
      .getByRole("button", { name: "Следваща стъпка", exact: true })
      .click();
    await expect(coach).toContainText("Въведете смяна");
    await expect(page.locator("#shift-entry")).toHaveClass(/training-target/);
    await coach
      .getByRole("button", { name: "Продължи обучението по-късно" })
      .click();
    await expect(coach).toHaveCount(0);
    await page.goto("/#training");
    await page
      .getByRole("button", { name: "Продължи обучението", exact: true })
      .click();
    await expect(coach).toContainText("СТЪПКА 2 / 11");
    for (let i = 0; i < 9; i++) {
      await shown();
      await coach
        .getByRole("button", { name: "Следваща стъпка", exact: true })
        .click();
    }
    await shown();
    await expect(coach).toContainText("Обяснете резултата");
    await coach.getByRole("button", { name: "Завърши", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Първото обучение е завършено." }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Повтори обучението", exact: true }),
    ).toBeVisible();
    // Reading one lesson again does not take the finished training away.
    await page.locator(".training-lesson").nth(2).click();
    await coach
      .getByRole("button", { name: "Продължи обучението по-късно" })
      .click();
    await page.goto("/#training");
    await expect(
      page.getByRole("button", { name: "Повтори обучението", exact: true }),
    ).toBeVisible();
    // What was read is kept by name: with another role the new lessons are not marked as read.
    await expect(page.locator(".training-course li.done")).toHaveCount(11);
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("factorymind.training.v1."))!;
      const saved = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...saved, complete: false, index: 99, lesson: "replay", done: ["workspace", "overview"] }));
    });
    await page.reload();
    await expect(page.locator(".training-course li.done")).toHaveCount(2);
    await expect(page.locator(".training-lesson[aria-current]")).toContainText("Върнете се към записано събитие");
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBeLessThanOrEqual(1);
    await page.screenshot({
      path: test
        .info()
        .outputPath(`training-${mobile ? "mobile" : "desktop"}.png`),
      fullPage: true,
      animations: "disabled",
    });
  });
test("admin navigation is visible and long sidebar names and team help wrap (mock API)", async ({
  page,
}) => {
  await company(page, "administrator");
  await page.route("**/rest/v1/profiles*", (r) =>
    r.fulfill({
      status: 200,
      json: {
        role: "administrator",
        display_name: "Heavy Clay · Администратор с по-дълго име",
      },
    }),
  );
  await page.reload();
  await page.getByRole("button", { name: "Още", exact: true }).click();
  for (const name of ["Финансов анализ", "Смени"])
    await expect(
      page.getByRole("navigation").getByRole("button", { name, exact: true }),
    ).toBeVisible();
  const name = page.locator(".user-card strong");
  await expect(name).toHaveCSS("white-space", "normal");
  await expect(name).toHaveCSS("overflow", "visible");
  await openSettings(page, "factory");
  await expect(page.locator("#business-branding")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("branding-settings.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.goto("/#team");
  await expect(
    page.getByRole("button", { name: "Добави член", exact: true }),
  ).toBeVisible();
});

test("training remains available when historical files fail to load", async ({
  page,
}) => {
  await mockOperator(page, "operator");
  await page.route("**/data/*.csv", (r) =>
    r.fulfill({ status: 503, body: "Temporarily unavailable" }),
  );
  await page.goto("/#training");
  await expect(
    page.getByRole("heading", {
      name: "От първи вход до първи извод.",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Започни обучението", exact: true }),
  ).toBeEnabled();
});
