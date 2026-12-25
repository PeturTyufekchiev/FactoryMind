import { expect, test, type Page } from "@playwright/test";
import { mockOperator, openSettings } from "./fixtures";

/** The test browser has no graphics card, so "auto" would mean light motion. */
async function open(page: Page, hash: string, lite: "on" | "off") {
  await page.addInitScript(
    (choice) => localStorage.setItem("factorymind.lite-motion.v1", choice),
    lite,
  );
  await mockOperator(page, "administrator");
  await page.goto(hash);
}

test("a new machine can be found, seen working and chosen", async ({ page }) => {
  await open(page, "/#settings", "off");
  await openSettings(page, "line");
  const picker = page.locator(".machine-picker").first();
  await picker.click();
  await page.getByRole("button", { name: "Хлебни изделия", exact: true }).click();
  const card = page.locator(".catalog-card", { hasText: "Тестомесачка" });
  await card.hover();
  await expect(card.locator(".live-model[data-ready] canvas")).toBeVisible();
  await card.click();
  await expect(picker).toContainText("Тестомесачка");
});

test("the catalog is the only picture choice, sorted by name, and closes without reopening", async ({
  page,
}) => {
  await open(page, "/#settings", "on");
  await openSettings(page, "line");
  await expect(page.locator(".machine-field-row select")).toHaveCount(0);
  const catalog = page.locator("dialog.machine-catalog"),
    picker = page.getByRole("button", { name: "Каталог за машина 1", exact: true });
  await picker.click();
  const labels = await catalog.locator(".catalog-card strong").allTextContents();
  expect(labels.length).toBeGreaterThan(40);
  expect(labels).toEqual(
    [...labels].sort((a, b) =>
      a.localeCompare(b, "bg-BG", { numeric: true, sensitivity: "base" }),
    ),
  );
  // The dark area around the window, then Esc: both must leave it closed.
  await page.mouse.click(3, 3);
  await expect(catalog).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(catalog).toHaveCount(0);
  await picker.click();
  await page.keyboard.press("Escape");
  await expect(catalog).toHaveCount(0);
});

test("the 3D view shows the models and still selects machines", async ({ page }) => {
  await open(page, "/#simulator", "off");
  await page.getByRole("button", { name: "3D", exact: true }).click();
  // Several test browsers drawing at once without a graphics card can take seconds.
  await expect(page.locator(".scene3d-world.with-models")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".scene3d-models canvas")).toHaveCount(1, { timeout: 20_000 });
  const machine = page.locator(".scene3d-machine").nth(3);
  await machine.click();
  await expect(machine).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await expect(page.locator(".factory-viewport image")).toHaveCount(6);
});

test("light motion keeps still pictures", async ({ page }) => {
  await open(page, "/#simulator", "on");
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  const pictures = page.locator(".factory-viewport image");
  await expect(pictures).toHaveCount(6);
  expect(
    await pictures.evaluateAll((all) => all.map((x) => x.getAttribute("href"))),
  ).not.toContainEqual(expect.stringContaining("-run"));
});
