import { expect, test, type Page } from "@playwright/test";
import { mockOperator } from "./fixtures";

// The other tests start with an answer; these start without one.
test.use({ storageState: { cookies: [], origins: [] } });

const card = (page: Page) => page.getByRole("region", { name: "Бисквитки" });
const saved = (page: Page, key: string) =>
  page.evaluate((k) => localStorage.getItem(k), key);
const optionalKeys = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage).filter((key) =>
      /^factorymind\.(theme|design|palette|boot-palette|language|click-sound|visited|achievements)/.test(
        key,
      ),
    ),
  );

test("refusing keeps settings for the visit only and never touches the session or the work", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("factorymind.click-sound.v1", "off");
    localStorage.setItem("factorymind.scenarios", "[]");
  });
  await mockOperator(page);
  await expect(card(page)).toBeVisible();
  // Before the answer nothing new is written and nothing old is deleted.
  expect(await optionalKeys(page)).toEqual(["factorymind.click-sound.v1"]);

  await page.getByRole("button", { name: "Откажи", exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await optionalKeys(page)).toEqual([]);
  expect(await saved(page, "factorymind.scenarios")).toBe("[]");
  expect(
    await saved(page, "sb-idlrxntzoposgxkbuknl-auth-token"),
  ).not.toBeNull();

  const html = page.locator("html");
  await page.getByRole("button", { name: "Светла", exact: true }).click();
  await page.getByLabel("Език на интерфейса").selectOption("en");
  await page.evaluate(() => (location.hash = "about"));
  await expect(page.getByRole("heading", { name: "Settings.", exact: true })).toHaveCount(0);
  await page.evaluate(() => (location.hash = "settings"));
  await expect(
    page.getByRole("heading", { name: "Settings.", exact: true }),
  ).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(await optionalKeys(page)).toEqual([]);

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Настройки.", exact: true }),
  ).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(card(page)).toHaveCount(0);
});

test("each group is saved on its own and the choice can be changed in Settings", async ({
  page,
}) => {
  await mockOperator(page);
  await page.getByRole("button", { name: "Избери какво да пазим" }).click();
  await expect(page.getByRole("switch", { name: /Необходими/ })).toBeDisabled();
  await page.getByRole("switch", { name: /Предпочитания/ }).check();
  await page.getByRole("button", { name: "Запази избора" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.getByLabel("Език на интерфейса").selectOption("en");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Settings.", exact: true }),
  ).toBeVisible();
  expect(await optionalKeys(page)).not.toContainEqual(
    expect.stringMatching(/visited|achievements/),
  );

  const change = page.getByRole("button", { name: "Change choice" });
  await change.click();
  const opened = page.getByRole("region", { name: "Cookies" });
  await expect(opened).toBeFocused();
  await expect(page.getByRole("switch", { name: /Preferences/ })).toBeChecked();
  await expect(page.getByRole("switch", { name: /Badges/ })).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(opened).toHaveCount(0);
  await expect(change).toBeFocused();
});

test("the card closes with an animation, and at once with reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  const accept = page.getByRole("button", { name: "Приеми", exact: true });
  const leaving = () =>
    card(page).evaluate((el) =>
      el.getAnimations().map((a) => (a as CSSAnimation).animationName),
    );
  await accept.click();
  expect(await leaving()).toEqual(["cookies-out"]);
  await expect(card(page)).toHaveCount(0);

  // Signed out there is no Settings page: the corner button opens it again.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const launcher = page.getByRole("button", { name: "Бисквитки" });
  await launcher.click();
  await expect(card(page)).toBeFocused();
  await page.getByRole("button", { name: "Затвори", exact: true }).click();
  await expect(card(page)).toHaveCount(0, { timeout: 200 });
  await expect(launcher).toBeFocused();
});

test("on a phone the sheet fits the screen, also when unfolded", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: "Избери какво да пазим" }).click();
  await expect(async () => {
    const box = (await card(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
    expect(box.y + box.height).toBeLessThanOrEqual(640);
  }).toPass();
  await page.getByRole("button", { name: "Откажи", exact: true }).click();
  await expect(card(page)).toHaveCount(0);
});
