import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";
test("appearance persists and machine models survive a saved layout", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.getByRole("button", { name: /Студио Виолетов/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-design", "studio");
  await expect(page.locator("html")).toHaveCSS("--bg", "#120f1d");
  await page.getByRole("button", { name: "Светла тема", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("--bg", "#f3eef9");
  await page.getByRole("button", { name: "Тъмна тема", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "studio");
  await page
    .getByLabel("Производител на машина 1", { exact: true })
    .fill("Тестов производител");
  await page.getByLabel("Модел на машина 1", { exact: true }).fill("TEST-100");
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
  await expect(
    page.getByLabel("Модел на машина 1", { exact: true }),
  ).toHaveValue("TEST-100");
  await page.goto("/#overview");
  await page.getByText("Оборудване и модели", { exact: true }).click();
  await expect(page.locator(".production-summary")).toContainText("TEST-100");
});
test("account deletion requires exact confirmation and reports server failure without deleting", async ({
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
    name: "Изтрий окончателно",
    exact: true,
  });
  await expect(button).toBeDisabled();
  await page.getByLabel("Текст за потвърждение на изтриването").fill("wrong");
  await expect(button).toBeDisabled();
  expect(requests).toBe(0);
  await page
    .getByLabel("Текст за потвърждение на изтриването")
    .fill("test@example.invalid");
  await button.click();
  await expect(page.getByRole("alert")).toContainText("Deletion test refused");
  expect(requests).toBe(1);
  await expect(
    page.getByRole("button", { name: "Изтрий фабриката / фирмата" }),
  ).toHaveCount(0);
});
