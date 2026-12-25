import { test, expect, type Page } from "@playwright/test";
import { mockOperator, openSettings } from "./fixtures";

const names = (page: Page) =>
  page
    .getByLabel(/^Име на машина \d+$/)
    .evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value));
const save = (page: Page) =>
  page.getByRole("button", { name: "Запази подредбата", exact: true }).click();
async function openLine(page: Page, role: "operator" | "administrator") {
  await mockOperator(page, role);
  await openSettings(page, "line");
  return page.locator("#factory-layout");
}

test("two machines removed quickly are both gone, and folded rows stay folded", async ({
  page,
}) => {
  const editor = await openLine(page, "administrator");
  for (let i = 0; i < 2; i++)
    await editor.getByRole("button", { name: "Добави машина" }).click();
  await editor.getByRole("button", { name: "Свий всички" }).click();
  const before = await names(page);
  // The rows leave with an animation; the second press comes while the first is still leaving.
  await editor.evaluate((root) => {
    const bins = [
      ...root.querySelectorAll<HTMLElement>('button[aria-label^="Премахни "]'),
    ];
    bins[1].click();
    bins[2].click();
  });
  await expect
    .poll(() => names(page))
    .toEqual(before.filter((_, i) => i !== 1 && i !== 2));
  await expect(
    editor.locator('.machine-folder-row [aria-expanded="true"]'),
  ).toHaveCount(0);
});

test("numbers in the grid are typed digit by digit, and a taken cell is explained", async ({
  page,
}) => {
  const editor = await openLine(page, "administrator");
  await editor.getByRole("button", { name: /^Грид редактор/ }).click();
  const metres = editor.getByLabel("Метри на клетка", { exact: true });
  await metres.click();
  await metres.press("ControlOrMeta+a");
  await metres.pressSequentially("0.5");
  await expect(metres).toHaveValue("0.5");
  const column = editor.getByLabel("Колона на избраната машина", { exact: true });
  await column.click();
  await column.press("ControlOrMeta+a");
  await column.pressSequentially("12");
  await expect(column).toHaveValue("12");
  await column.fill("2");
  await expect(editor.getByRole("alert")).toContainText("заета");
  // Another machine is another question: the old answer goes away.
  await editor.getByLabel("Избрана машина в грида").selectOption({ index: 2 });
  await expect(editor.getByRole("alert")).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "Свободна клетка: колона 5, ред 7" }),
  ).toBeVisible();
});

test("a wrong value is named, and its field is shown even in a folded part", async ({
  page,
}) => {
  const editor = await openLine(page, "administrator");
  await editor.getByLabel("Продукт на линията", { exact: true }).fill("");
  await save(page);
  await expect(editor.getByRole("alert")).toContainText("поле: Продукт.");
  await expect(
    editor.getByLabel("Продукт на линията", { exact: true }),
  ).toBeFocused();
  await editor.getByLabel("Продукт на линията", { exact: true }).fill("Тухли");
  const belts = editor.getByRole("button", { name: /^Ленти и транспорт/ });
  await belts.click();
  const speed = editor.getByLabel("Скорост на лента 2", { exact: true });
  await speed.fill("");
  await belts.click();
  await expect(belts).toHaveAttribute("aria-expanded", "false");
  await save(page);
  await expect(editor.getByRole("alert")).toContainText("Невалидна лента след „");
  await expect(belts).toHaveAttribute("aria-expanded", "true");
  await expect(speed).toBeFocused();
});

test("an unsaved line waits for its person, and the bar for saving stays within reach", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const editor = await openLine(page, "administrator");
  const bar = editor.locator(".layout-save-body");
  /** What a press at the lower edge of the screen would meet. */
  const pressed = () =>
    page.evaluate(
      () =>
        !!document
          .elementFromPoint(innerWidth / 2, innerHeight - 30)
          ?.closest(".layout-save"),
    );
  await expect(bar).not.toBeInViewport();
  expect(await pressed()).toBe(false);
  await editor.getByLabel("Име на линията", { exact: true }).fill("Нощна линия");
  await expect(bar).toBeInViewport({ ratio: 0.95 });
  await expect(bar).toContainText("Имате незапазени промени");
  await expect.poll(pressed).toBe(true);
  await page.evaluate(() => (location.hash = "overview"));
  await expect(editor).toHaveCount(0);
  await page.evaluate(() => (location.hash = "settings"));
  await openSettings(page, "line");
  await expect(editor.getByLabel("Име на линията", { exact: true })).toHaveValue(
    "Нощна линия",
  );
  await editor.getByRole("button", { name: "Отмени промените" }).click();
  await expect(
    editor.getByLabel("Име на линията", { exact: true }),
  ).not.toHaveValue("Нощна линия");
  // The answer is read, then the bar goes back under the edge.
  await expect(bar).not.toBeInViewport({ timeout: 10000 });
});

test("an operator reads the line and is offered nothing to save", async ({
  page,
}) => {
  const editor = await openLine(page, "operator");
  await expect(editor.getByLabel("Име на линията", { exact: true })).toBeDisabled();
  await expect(
    editor.getByRole("button", { name: /Запази подредбата|Отмени промените|Добави машина/ }),
  ).toHaveCount(0);
});

test("a machine with an exact model opens the place for its manual", async ({
  page,
}) => {
  const editor = await openLine(page, "administrator");
  const documents = editor
    .getByRole("button", { name: /^Ръководства и документи/ })
    .first();
  await expect(documents).toHaveAttribute("aria-expanded", "false");
  await editor
    .getByLabel("Вариант на машина 1", { exact: true })
    .selectOption("exact");
  await expect(documents).toHaveAttribute("aria-expanded", "true");
  await expect(documents).toContainText("симулаторът иска качено ръководство");
});

test("the whole grid is in sight at laptop widths, with the menu folded or open", async ({
  page,
}) => {
  const editor = await openLine(page, "administrator");
  await editor.getByRole("button", { name: /^Грид редактор/ }).click();
  const hidden = () =>
    editor
      .locator(".grid-board-scroll")
      .evaluate((b) => b.scrollWidth - b.clientWidth);
  for (const width of [1366, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(hidden).toBeLessThanOrEqual(1);
  }
  await page.getByRole("button", { name: "Разгъни менюто" }).click();
  await expect.poll(hidden).toBeLessThanOrEqual(1);
});

test("a field reached with Tab is not left behind the bar for saving", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const editor = await openLine(page, "administrator");
  await editor.getByLabel("Име на линията", { exact: true }).fill("Нова");
  await expect(editor.locator(".layout-save-body")).toBeInViewport({ ratio: 0.95 });
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const covered = () =>
      page.evaluate(() => {
        const at = document.activeElement!,
          bar = document.querySelector(".layout-save-body")!;
        // The drawn machines are taller than what is left of the screen.
        if (!at.matches("input, select, button") || bar.contains(at)) return "";
        return at.getBoundingClientRect().bottom >
          bar.getBoundingClientRect().top + 1
          ? at.outerHTML.slice(0, 120)
          : "";
      });
    await expect.poll(covered).toBe("");
  }
});
