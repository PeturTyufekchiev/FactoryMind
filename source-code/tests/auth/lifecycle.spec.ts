import { test, expect } from "@playwright/test";
import { mockOperator, openSettings } from "./fixtures";
test("appearance persists and machine models survive a saved layout", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await openSettings(page, "themes");
  await page.getByRole("button", { name: /Студио Виолетов/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "studio");
  await expect(page.locator("html")).toHaveCSS("--bg", "#120f1d");
  await page.getByRole("button", { name: "Светла тема", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("--bg", "#f3eef9");
  await page.getByRole("button", { name: "Тъмна тема", exact: true }).click();
  await page.reload();
  await openSettings(page, "line");
  await expect(page.locator("html")).toHaveAttribute("data-design", "studio");
  await page
    .getByLabel("Производител на машина 1", { exact: true })
    .fill("Тестов производител");
  await page.getByLabel("Модел на машина 1", { exact: true }).fill("TEST-100");
  await page
    .getByRole("button", { name: /^Ръководства и документи/ })
    .first()
    .click();
  await expect(
    page
      .locator(".machine-resources")
      .first()
      .getByRole("link", { name: /Google/ }),
  ).toHaveCount(3);
  await page
    .getByRole("button", { name: "Запази подредбата", exact: true })
    .click();
  await page.reload();
  await openSettings(page, "line");
  await expect(
    page.getByLabel("Модел на машина 1", { exact: true }),
  ).toHaveValue("TEST-100");
  await page.goto("/#overview");
  await page.getByRole("button", { name: "Виж подробно", exact: true }).click();
  await page.getByText("Оборудване и модели", { exact: true }).click();
  await expect(page.locator(".production-summary")).toContainText("TEST-100");
});
test("account deletion requires exact confirmation and a full hold, and reports server failure without deleting", async ({
  page,
}) => {
  await mockOperator(page);
  let requests = 0;
  await page.route("**/rest/v1/rpc/delete_my_account", async (route) => {
    requests++;
    expect(route.request().postDataJSON().p_confirmation).toBe(
      "test@example.invalid",
    );
    await route.fulfill({
      status: 400,
      json: { message: "Deletion test refused" },
    });
  });
  await page
    .getByRole("button", { name: "Изтрий моя акаунт", exact: true })
    .click();
  const button = page.getByRole("button", {
    name: /Задръжте, за да изтриете окончателно/,
  });
  await expect(button).toBeDisabled();
  await page.getByLabel("Текст за потвърждение на изтриването").fill("wrong");
  await expect(button).toBeDisabled();
  expect(requests).toBe(0);
  await page
    .getByLabel("Текст за потвърждение на изтриването")
    .fill("test@example.invalid");
  // A click or a short hold does nothing; only a full hold deletes.
  await button.click();
  await page.waitForTimeout(300);
  expect(requests).toBe(0);
  await button.hover();
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(400);
  expect(requests).toBe(0);
  await page.mouse.down();
  await page.waitForTimeout(1400);
  await page.mouse.up();
  await expect(page.getByRole("alert")).toContainText("Deletion test refused");
  expect(requests).toBe(1);
  await expect(
    page.getByRole("button", { name: "Изтрий фабриката / фирмата" }),
  ).toHaveCount(0);
});
test("deleting the account also clears its data sets kept in this browser", async ({
  page,
}) => {
  await mockOperator(page);
  await page.route("**/rest/v1/rpc/delete_my_account", (route) =>
    route.fulfill({ status: 200, json: null }),
  );
  const mine = "00000000-0000-4000-a000-000000000099";
  // Names of the archived sets after optionally adding some.
  const archive = (add: { id: string; owner: string }[] = []) =>
    page.evaluate(
      (items) =>
        new Promise<string[]>((resolve, reject) => {
          const request = indexedDB.open("factorymind-data-versions", 1);
          request.onupgradeneeded = () =>
            request.result.createObjectStore("versions", { keyPath: "id" });
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const tx = request.result.transaction("versions", "readwrite");
            const store = tx.objectStore("versions");
            for (const item of items) store.add({ ...item, workspace: "w" });
            const keys = store.getAllKeys();
            tx.oncomplete = () => {
              request.result.close();
              resolve(keys.result as string[]);
            };
          };
        }),
      add,
    );
  expect(
    await archive([
      { id: "mine", owner: mine },
      { id: "other", owner: "someone-else" },
    ]),
  ).toEqual(["mine", "other"]);
  await page
    .getByRole("button", { name: "Изтрий моя акаунт", exact: true })
    .click();
  await page
    .getByLabel("Текст за потвърждение на изтриването")
    .fill("test@example.invalid");
  await page
    .getByRole("button", { name: /Задръжте, за да изтриете окончателно/ })
    .hover();
  await page.mouse.down();
  await page.waitForTimeout(1400);
  await page.mouse.up();
  await expect.poll(() => archive().catch(() => null)).toEqual(["other"]);
});
