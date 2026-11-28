import { test, expect } from "@playwright/test";
test("configured app requires real login and rejects invalid credentials", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Добре дошли отново." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Поглед върху производството." }),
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
      "Неуспешен вход. Проверете данните и конфигурацията на профила.",
    ),
  ).toBeVisible();
});
