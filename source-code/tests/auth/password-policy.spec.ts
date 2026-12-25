import { mockOperator } from "./fixtures";
import { test, expect, type Page } from "@playwright/test";
import { LEGAL_PAGES, TERMS_VERSION } from "../../src/domain/terms";
const message = "Паролата трябва да съдържа: минимум 8 символа.";
test("signup rejects a seven-character password visibly without contacting Auth", async ({
  page,
}) => {
  let writes = 0;
  await page.route("**/auth/v1/**", async (route) => {
    writes++;
    await route.fulfill({
      status: 400,
      json: { error_code: "unexpected_request" },
    });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Създай акаунт", exact: true })
    .click();
  await page.getByLabel("Име", { exact: true }).fill("Test operator");
  await page.getByLabel("Име на фирмата", { exact: true }).fill("Тест ООД");
  await page.getByLabel("Имейл", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("Abc1!xy");
  await expect(page.locator("#signup-password-hint li.met")).toHaveCount(4);
  await expect(page.locator("#signup-password-hint .password-strength")).toHaveAttribute("data-level", "4");
  // Green and red of their own: the palette of the sign-in page turns --green into its cream accent.
  await expect(page.locator("#signup-password-hint li.met").first()).toHaveCSS("color", "rgb(79, 208, 139)");
  await expect(page.locator("#signup-password-hint li:not(.met)")).toHaveCSS("color", "rgb(255, 143, 134)");
  await page
    .getByRole("button", { name: "Създай профил", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText(message);
  await page.screenshot({
    path: test.info().outputPath("minimum-password.png"),
    fullPage: true,
  });
  expect(writes).toBe(0);
});
test("signup accepts a password that meets every rule and shows confirmation instructions (mocked Auth)", async ({
  page,
}) => {
  let received: Record<string, unknown> | null = null;
  // The leaked-password lookup is a real web service; here it reports no match.
  await page.route("https://api.pwnedpasswords.com/**", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  await page.route("**/auth/v1/signup**", async (route) => {
    received = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      json: {
        id: "00000000-0000-4000-a000-000000000099",
        aud: "authenticated",
        role: "authenticated",
        email: "test@example.invalid",
        identities: [],
        user_metadata: {},
        app_metadata: { provider: "email" },
        created_at: new Date().toISOString(),
      },
    });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Създай акаунт", exact: true })
    .click();
  await page.getByLabel("Име", { exact: true }).fill("Test operator");
  await page.getByLabel("Име на фирмата", { exact: true }).fill("Тест ООД");
  await page.getByLabel("Имейл", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("Abcdef1!");
  const create = page.getByRole("button", { name: "Създай профил", exact: true });
  const terms = page.getByRole("checkbox", { name: /^Приемам/ });
  await expect(terms).toHaveCount(LEGAL_PAGES ? 1 : 0);
  if (LEGAL_PAGES) {
    // Without accepting the terms nothing is sent.
    await create.click();
    await expect(terms).toBeFocused();
    expect(received).toBeFalsy();
    await terms.check();
  }
  await create.click();
  await expect(page.getByRole("status")).toContainText(
    "Изпратихме писмо за потвърждение",
  );
  // What comes next is there: the form for signing in, and the letter once more.
  await expect(page.getByRole("button", { name: "Влез в FactoryMind", exact: true })).toBeVisible();
  await expect(page.getByLabel("Имейл", { exact: true })).toHaveValue("test@example.invalid");
  await expect(page.getByRole("button", { name: /отново|ново писмо/i })).toBeVisible();
  expect(received).toMatchObject({
    password: "Abcdef1!",
    data: { display_name: "Test operator" },
  });
  // Nobody is recorded as having accepted terms that were not shown.
  expect((received as { data: Record<string, unknown> }).data.terms_version).toBe(
    LEGAL_PAGES ? TERMS_VERSION : undefined,
  );
  expect(received).not.toHaveProperty("role");
});
test("login allows an existing seven-character password to reach Auth (mocked Auth)", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/auth/v1/token**", async (route) => {
    requests++;
    await route.fulfill({
      status: 400,
      json: {
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
      },
    });
  });
  await page.goto("/");
  await page.getByLabel("Имейл", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("1234567");
  await page
    .getByRole("button", { name: "Влез в FactoryMind", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Неуспешен вход.");
  expect(requests).toBe(1);
});
test("password change rejects short or mismatched passwords without an update request (mocked session)", async ({
  page,
}) => {
  await mockOperator(page);
  let updates = 0;
  page.on("request", (r) => {
    if (r.method() === "PUT" && r.url().includes("/auth/v1/user")) updates++;
  });
  await page.getByLabel("Текуща парола", { exact: true }).fill("oldpass");
  await page.getByLabel("Нова парола", { exact: true }).fill("Abc1!xy");
  await page
    .getByLabel("Потвърдете новата парола", { exact: true })
    .fill("Abc1!xy");
  await page
    .getByRole("button", { name: "Смени паролата", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText(message);
  await page.getByLabel("Нова парола", { exact: true }).fill("Abcdef1!");
  await page
    .getByLabel("Потвърдете новата парола", { exact: true })
    .fill("Abcdef1?");
  await page
    .getByRole("button", { name: "Смени паролата", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveText("Паролите не съвпадат.");
  expect(updates).toBe(0);
});
test("password change accepts a password that meets every rule and clears secret fields (mocked session)", async ({
  page,
}) => {
  await mockOperator(page);
  await page.getByLabel("Текуща парола", { exact: true }).fill("oldpass");
  await page.getByLabel("Нова парола", { exact: true }).fill("Abcdef1!");
  await page
    .getByLabel("Потвърдете новата парола", { exact: true })
    .fill("Abcdef1!");
  await page
    .getByRole("button", { name: "Смени паролата", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Паролата е сменена успешно.",
  );
  await expect(page.getByLabel("Нова парола", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Текуща парола", { exact: true })).toHaveValue(
    "",
  );
});
test("password change checks the old password before sending an update (mocked session)", async ({
  page,
}) => {
  await mockOperator(page);
  let updates = 0;
  page.on("request", (r) => {
    if (r.method() === "PUT" && r.url().includes("/auth/v1/user")) updates++;
  });
  await page
    .getByLabel("Текуща парола", { exact: true })
    .fill("wrong-current-password");
  await page.getByLabel("Нова парола", { exact: true }).fill("Abcdef1!");
  await page
    .getByLabel("Потвърдете новата парола", { exact: true })
    .fill("Abcdef1!");
  await page
    .getByRole("button", { name: "Смени паролата", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Текущата парола е неправилна",
  );
  expect(updates).toBe(0);
});
