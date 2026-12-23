import { test, expect } from "@playwright/test";
import { mockOperator } from "./fixtures";
import { mockMaintenance } from "./maintenance-fixture";
test("financial examples stay placeholders and do not produce a result until entered", async ({
  page,
}) => {
  await mockOperator(page, "administrator");
  await page.goto("/#finance");
  const investment = page.getByLabel("Инвестиция · €", { exact: true });
  await expect(investment).toHaveAttribute("placeholder", "10000");
  await expect(investment).toHaveValue("");
  await expect(
    page.getByText("Нетна полза за периода", { exact: true }),
  ).toHaveCount(0);
  await expect(investment).toHaveAccessibleDescription(/10000/);
  await page
    .locator(".panel")
    .first()
    .screenshot({
      path: test.info().outputPath("financial-examples.png"),
      animations: "disabled",
    });
  await page.goto("/#settings");
  await page
    .getByLabel("Език на интерфейса", { exact: true })
    .selectOption("en");
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Financial analysis", exact: true })
    .click();
  await expect(
    page.getByText(
      "One-time investment for the improvement being considered.",
      { exact: false },
    ),
  ).toBeVisible();
});
for (const role of ["operator", "editor", "administrator"] as const)
  test(`${role} sees examples in authorized maintenance fields without changing stored data`, async ({
    page,
  }) => {
    const { tables, calls } = await mockMaintenance(page, role);
    await page
      .getByRole("tab", { name: "Аварии и диагностика", exact: true })
      .click();
    const description = page.getByLabel("Описание на аварията", {
      exact: true,
    });
    await expect(description).toHaveValue("");
    await expect(description).toHaveAttribute(
      "placeholder",
      "Машината спря по време на нормален работен цикъл",
    );
    await expect(description).toHaveAccessibleDescription(/Пример/);
    expect(tables.asset_incidents).toHaveLength(0);
    expect(calls).not.toContain("register_asset_incident");
    if (role !== "operator") {
      await page.getByRole("tab", { name: "Паспорти", exact: true }).click();
      await expect(
        page.getByLabel("Праг температура °C", { exact: true }),
      ).toHaveAccessibleDescription(/Не е препоръчителен праг/);
    }
  });
