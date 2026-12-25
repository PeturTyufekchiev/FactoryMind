import { test, expect } from "@playwright/test";
import { mockOperator, openSettings } from "./fixtures";

test("custom theme stays last and machine folders expand without losing draft edits", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#settings");
  await expect(page.locator(".appearance-choice").last()).toContainText(
    "Собствена тема",
  );
  await openSettings(page, "line");
  const folders = page.locator(".machine-folder-row .machine-folder-toggle");
  await expect(folders).toHaveCount(6);
  await expect(folders.first()).toHaveAttribute("aria-expanded", "true");
  await expect(folders.nth(1)).toHaveAttribute("aria-expanded", "false");
  await folders.nth(1).click();
  await page
    .getByLabel("Модел на машина 2", { exact: true })
    .fill("CUTTER-DRAFT");
  await folders.nth(1).click();
  await expect(folders.nth(1)).toHaveAttribute("aria-expanded", "false");
  await folders.nth(1).click();
  await expect(
    page.getByLabel("Модел на машина 2", { exact: true }),
  ).toHaveValue("CUTTER-DRAFT");
  await page.getByRole("button", { name: "Свий всички", exact: true }).click();
  for (let i = 0; i < 6; i++)
    await expect(folders.nth(i)).toHaveAttribute("aria-expanded", "false");
  await page
    .getByRole("button", { name: "Разгъни всички", exact: true })
    .click();
  await expect(folders.nth(5)).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Свий всички", exact: true }).click();
  await page
    .locator("#factory-layout")
    .screenshot({
      path: test.info().outputPath("machine-folders.png"),
      animations: "disabled",
    });
  await page.locator(".settings-tabs button").first().click();
  await page
    .getByLabel("Език на интерфейса", { exact: true })
    .selectOption("en");
  await expect(page.locator(".appearance-choice").last()).toContainText(
    "Custom theme",
  );
});
test("zoomed 3D camera pans with drag and trackpad and preserves machine selection and simulation clock", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockOperator(page);
  await page.goto("/#simulator");
  await page.getByRole("button", { name: "3D", exact: true }).click();
  await page
    .getByLabel("Приближаване на 3D изгледа", { exact: true })
    .fill("2");
  const view = page.getByLabel("Интерактивна 3D фабрика", { exact: true }),
    world = page.locator(".scene3d-world");
  const pan = () =>
    world.evaluate((el) =>
      (el as HTMLElement).style.transform
        .match(/translate3d\(([^)]+)/)![1]
        .split(",")
        .slice(0, 2)
        .map((v) => Math.round(parseFloat(v) * 100) / 100 || 0),
    );
  await view.scrollIntoViewIfNeeded();
  const box = (await view.boundingBox())!;
  const x = box.x + box.width * 0.2,
    y = box.y + box.height * 0.2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 50, { steps: 6 });
  await page.mouse.up();
  await expect.poll(pan).toEqual([100, 50]);
  await view.hover();
  await page.mouse.wheel(60, 80);
  await expect.poll(pan).toEqual([40, -30]);
  await view.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(pan).toEqual([0, -30]);
  await page.keyboard.press("Home");
  await expect.poll(pan).toEqual([0, 0]);
  await page.locator(".scene3d-machine").first().click();
  await expect(page.locator(".scene3d-machine").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".clock strong")).toHaveText("00:00");
});
for (const role of ["editor", "administrator"] as const)
  test(`new ${role} lands in training, can skip and is not redirected again`, async ({
    page,
  }) => {
    await mockOperator(
      page,
      role,
      "00000000-0000-4000-a000-000000000099",
      true,
      true,
    );
    await expect(page).toHaveURL(/#training$/);
    await expect(
      page.getByRole("heading", {
        name: "Добре дошли във FactoryMind",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Пропусни засега", exact: true })
      .click();
    await expect(page).toHaveURL(/#overview$/);
    await page.reload();
    await expect(page).toHaveURL(/#overview$/);
    // Help pages sit behind "Още" in the sidebar.
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Още", exact: true })
      .click();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Първи стъпки", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Започни обучението", exact: true }),
    ).toBeVisible();
  });
test("walking away from the welcome through the menu counts as skipping it", async ({ page }) => {
  await mockOperator(page, "editor", "00000000-0000-4000-a000-000000000099", true, true);
  await expect(page).toHaveURL(/#training$/);
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  const settings = page.getByRole("heading", { name: "Смяна на парола", exact: true });
  await expect(settings).toBeVisible();
  await page.reload();
  await expect(settings).toBeVisible();
  await expect(page).toHaveURL(/#settings$/);
});
test("new user can start training and the onboarding choice is sent only as personal metadata", async ({
  page,
}) => {
  await mockOperator(
    page,
    "editor",
    "00000000-0000-4000-a000-000000000099",
    true,
    true,
  );
  const request = page.waitForRequest(
    (r) => r.method() === "PUT" && r.url().includes("/auth/v1/user"),
  );
  await page
    .getByRole("button", { name: "Започни обучението", exact: true })
    .click();
  const body = (await request).postDataJSON();
  expect(body.data).toEqual({ factorymind_onboarding_v1: "started" });
  await expect(
    page.getByRole("complementary", { name: "Водач за обучение" }),
  ).toBeVisible();
});
