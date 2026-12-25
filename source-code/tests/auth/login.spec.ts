import { test, expect } from "@playwright/test";
import { paletteTokens, palettes } from "../../src/domain/appearance";
import { mockOperator } from "./fixtures";
test("configured app requires real login and rejects invalid credentials", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Добре дошли отново." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Обзор." }),
  ).toHaveCount(0);
  await page
    .getByLabel("Имейл", { exact: true })
    .fill("factorymind-nonexistent-user@example.invalid");
  await page
    .getByLabel("Парола", { exact: true })
    .fill("invalid-test-password-not-a-real-account");
  await page.getByRole("button", { name: "Влез в FactoryMind" }).click();
  await expect(
    page.getByText(
      "Неуспешен вход. Проверете имейла и паролата.",
    ),
  ).toBeVisible();
});

test("an empty or half typed field says what is missing in the language of the page", async ({ page }) => {
  let sent = 0;
  await page.route("**/auth/v1/token**", (route) => {
    sent++;
    return route.fulfill({ status: 400, json: { error_code: "invalid_credentials", msg: "Invalid login credentials" } });
  });
  await page.goto("/");
  const email = page.getByLabel("Имейл", { exact: true }),
    enter = page.getByRole("button", { name: "Влез в FactoryMind" });
  const says = () => email.evaluate((e: HTMLInputElement) => e.validationMessage);
  await enter.click();
  await expect(email).toBeFocused();
  expect(await says()).toBe("Попълнете това поле.");
  await email.fill("ime");
  await enter.click();
  expect(await says()).toBe("Въведете цял имейл, например ime@firma.bg.");
  await email.fill("ime@example.invalid");
  expect(await says()).toBe("");
  await page.getByLabel("Парола", { exact: true }).fill("not-a-real-password");
  await enter.click();
  await expect.poll(() => sent).toBe(1);
  await page.evaluate(() => localStorage.setItem("factorymind.language", "en"));
  await page.reload();
  await page.getByRole("button", { name: "Sign in to FactoryMind" }).click();
  expect(await page.locator('input[type="email"]').evaluate((e: HTMLInputElement) => e.validationMessage)).toBe("Fill in this field.");
});

for (const [motion, files] of [
  ["no-preference", ["login-line-run-small.mp4", "login-line.webp"]],
  ["reduce", ["login-line.webp"]],
] as const)
  test(`a phone shows the whole sign-in form at once and the light line (motion: ${motion})`, async ({
    page,
  }) => {
    const loaded = new Set<string>();
    page.on("request", (request) => {
      if (request.url().includes("login-line"))
        loaded.add(request.url().split("/").pop()!);
    });
    await page.emulateMedia({ reducedMotion: motion });
    // The test browser draws without a graphics card, which alone would keep the line still.
    await page.addInitScript(() =>
      localStorage.setItem("factorymind.lite-motion.v1", "off"),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Влез в FactoryMind" }),
    ).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".login-line img")).toHaveCSS("opacity", "1");
    const film = page.locator(".login-line video");
    if (files.length > 1) await expect(film).toHaveCSS("opacity", "1");
    else await expect(film).toHaveCount(0);
    expect([...loaded].sort()).toEqual(files);
  });

test("a line that cannot play leaves the still picture", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("factorymind.lite-motion.v1", "off"),
  );
  // The public host answers a missing file with the page itself.
  await page.route("**/login-line-run*", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("/");
  await expect(page.locator(".login-line img")).toHaveCSS("opacity", "1");
  await expect(page.locator(".login-line video")).toHaveCSS("opacity", "0");
});

test("sign-in is always Onyx and gives the person's own look back (mocked Auth)", async ({
  page,
}) => {
  // A look saved earlier wins over the default, which is Onyx as well.
  await page.addInitScript(
    (id) => localStorage.setItem(`factorymind.design.${id}`, "command"),
    "00000000-0000-4000-a000-000000000099",
  );
  await mockOperator(page);
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-design", "command");
  const key = "sb-idlrxntzoposgxkbuknl-auth-token";
  const remembered = () =>
    page.evaluate(() => localStorage.getItem("factorymind.boot-palette.v1"));
  await page.getByRole("button", { name: "Светла тема", exact: true }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect.poll(remembered).toContain('"theme":"light"');
  const look = await remembered();
  const session = await page.evaluate((k) => localStorage.getItem(k), key);

  await page
    .getByRole("button", { name: "Меню на профила", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Изход", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Добре дошли отново." }),
  ).toHaveCSS("color", "rgb(239, 233, 223)");
  await expect(page.locator(".login-page")).toHaveCSS(
    "background-color",
    "rgb(31, 31, 33)",
  );
  expect(await remembered()).toBe(look);

  // The next visit starts signed out; the look must still come back after signing in.
  await page.addInitScript((k) => localStorage.removeItem(k), key);
  await page.reload();
  await expect(root).toHaveAttribute("data-design", "onyx");
  await page.route("**/auth/v1/token*", (route) =>
    route.fulfill({ json: JSON.parse(session!) }),
  );
  await page.getByLabel("Имейл", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("test-only-password");
  await page.getByRole("button", { name: "Влез в FactoryMind" }).click();
  await expect(
    page.getByRole("button", { name: "Меню на профила", exact: true }),
  ).toBeVisible();
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(root).toHaveAttribute("data-design", "command");
  await expect(root).toHaveCSS("--bg", "#edf2f4");
});

test("signed out, even the first loader is Onyx whatever look is remembered", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "factorymind.boot-palette.v1",
      '{"version":1,"theme":"light","design":"sand","scheme":"light","colors":{"--bg":"#ffffff","--text":"#111111"}}',
    ),
  );
  await page.route(/\/(?:src\/main\.tsx|assets\/index-[^/]+\.js)/, (route) =>
    route.abort(),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".boot-loader")).toHaveCSS(
    "background-color",
    "rgb(31, 31, 33)",
  );
  // The colours are written by hand in index.html, so they must match the palette.
  for (const [name, value] of Object.entries(paletteTokens(palettes.onyx)))
    await expect(page.locator("html")).toHaveCSS(name, value);
});

test("an account without a role stays on the Onyx page with a clear message (mocked Auth)", async ({
  page,
}) => {
  await mockOperator(page);
  await page.route("**/rest/v1/profiles*", (route) =>
    route.fulfill({
      status: 406,
      json: { code: "PGRST116", message: "0 rows" },
    }),
  );
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(
    "Профилът ви още няма достъп.",
  );
  await expect(page.locator("html")).toHaveAttribute("data-design", "onyx");
  await expect(page.locator(".login-page")).toHaveCSS(
    "background-color",
    "rgb(31, 31, 33)",
  );
});
test("without a connection nobody is told their password is wrong or that a letter is on its way", async ({
  page,
}) => {
  await page.route("**/auth/v1/**", (route) => route.abort());
  await page.goto("/");
  await page.getByLabel("Имейл", { exact: true }).fill("someone@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("Some-password-1");
  await page.getByRole("button", { name: "Влез в FactoryMind", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Няма връзка със сървъра");
  await page.getByRole("button", { name: "Забравена парола?", exact: true }).click();
  await page.getByRole("button", { name: "Изпрати линк", exact: true }).click();
  await expect(page.locator(".note.error")).toContainText("Няма връзка със сървъра");
  await expect(page.getByText(/изпратихме линк/)).toHaveCount(0);
});
