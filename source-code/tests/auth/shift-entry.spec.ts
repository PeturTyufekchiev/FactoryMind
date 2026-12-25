import { test, expect, type Page } from "@playwright/test";
import { companies, mockOperator } from "./fixtures";
import { clayFactory } from "../../src/domain/factories";
import { emptyShift, shiftsCsv } from "../../src/domain/manual-entry";

const workspace = "00000000-0000-4000-b000-0000000000aa";
const shift = { ...emptyShift(), date: "2026-12-10", shift: "A" as const, plannedMinutes: 480, speed: 10, total: 4500, good: 4400, unplannedStopMinutes: 20 };
/** A company with one typed shift; public.add_shift itself is tested against the real SQL in src/domain/add-shift.test.ts. */
async function company(page: Page, role: "operator" | "administrator", shifts = [shift]) {
  const empty = { oee: "/data/empty-oee.csv", downtime: "/data/empty-downtime.csv" };
  const row = {
    id: workspace,
    profile: { ...clayFactory, id: "firm-test", name: "Стъкло АД", product: "Буркани", baseline: { ...clayFactory.baseline, factoryId: "firm-test" }, datasets: { before: { label: "Основен период", ...empty }, after: { label: "Сравнителен период", ...empty } } },
    csv_files: { beforeOee: { name: "смени.csv", text: shiftsCsv(shifts) } },
    revision: 1,
  };
  const sent: Record<string, unknown>[] = [];
  await mockOperator(page, role);
  await page.route("**/rest/v1/rpc/my_business_access*", (r) => r.fulfill({ json: [{ workspace_id: workspace, role }] }));
  await page.route("**/rest/v1/business_workspaces*", (r) => companies(r, [row]));
  await page.route("**/rest/v1/rpc/save_business", (r) => {
    row.csv_files = r.request().postDataJSON().p_csv_files;
    return r.fulfill({ json: ++row.revision });
  });
  await page.route("**/rest/v1/rpc/add_shift", (r) => {
    const body = r.request().postDataJSON();
    sent.push(body);
    const line = shiftsCsv([{ ...shift, date: body.p_date, shift: body.p_shift, total: body.p_total, good: body.p_total - body.p_scrap, unplannedStopMinutes: body.p_stop_minutes }]).trim().split("\r\n")[1];
    row.csv_files.beforeOee.text = `${row.csv_files.beforeOee.text.trimEnd()}\r\n${line} · Test operator\r\n`;
    return r.fulfill({ json: { added: true, files: { beforeOee: row.csv_files.beforeOee }, revision: ++row.revision } });
  });
  // The next address is a fresh visit, not a move inside the open page.
  await page.goto("about:blank");
  return { row, sent };
}

test("an operator on a phone lands on the shift, enters three numbers and sees it saved with a name", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { sent } = await company(page, "operator");
  // Without a hash, as from an address typed on the phone.
  await page.goto("/");
  await expect(page).toHaveURL(/#data$/);
  const save = page.getByRole("button", { name: "Запази", exact: true });
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(page.getByText("Въведете колко бройки са произведени.")).toBeVisible();
  expect(sent).toHaveLength(0);
  await page.getByLabel("Произведени", { exact: true }).fill("4600");
  await page.getByLabel("Брак", { exact: true }).fill("5000");
  await expect(page.getByText("Бракът не може да е повече от произведените.")).toBeVisible();
  await page.getByLabel("Брак", { exact: true }).fill("50");
  await page.getByLabel("Престой", { exact: true }).fill("15");
  await save.click();
  await expect(page.getByText("Записано:", { exact: false })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ p_workspace: workspace, p_planned_minutes: 480, p_speed: 10, p_total: 4600, p_scrap: 50, p_stop_minutes: 15, p_again: false });
  await expect(page.getByLabel("Произведени", { exact: true })).toHaveValue("");
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  await expect(page.locator(".saved-row")).toHaveCount(2);
  await expect(page.locator(".saved-row").first()).toContainText("Test operator");
  // The correction belongs to the administrator.
  await page.locator(".saved-row").first().click();
  await expect(page.getByRole("button", { name: "Изтрий смяната" })).toHaveCount(0);
});

test("spoken numbers fill the form with the reason, and only the button saves them", async ({ page }) => {
  await page.addInitScript(() => {
    class Speech {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: "Произведени 4600, брак 50, престой 15 минути, липса на материал" }]] });
          this.onend?.();
        }, 50);
      }
      abort() {}
    }
    Object.assign(window, { SpeechRecognition: Speech, webkitSpeechRecognition: Speech });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const { sent } = await company(page, "operator");
  await page.goto("/#data");
  await page.getByRole("button", { name: "Кажете числата" }).click();
  await expect(page.getByLabel("Произведени", { exact: true })).toHaveValue(/^4.?600$/);
  await expect(page.getByLabel("Брак", { exact: true })).toHaveValue("50");
  await expect(page.getByLabel("Престой", { exact: true })).toHaveValue("15");
  await expect(page.getByRole("button", { name: "Липса на материал" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Проверете числата и натиснете „Запази“.")).toBeVisible();
  expect(sent).toHaveLength(0);
  const machine = clayFactory.baseline.machines[1].name;
  await page.getByRole("button", { name: machine, exact: true }).click();
  await page.getByRole("button", { name: "Запази", exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ p_total: 4600, p_scrap: 50, p_stop_minutes: 15, p_reason: "MATERIAL", p_machine: machine });
});

test("a shift nobody entered is asked for, opens with its date, and a day off is remembered", async ({ page }) => {
  const back = (days: number) => new Date(Date.now() - days * 86_400_000).toLocaleDateString("sv");
  const every = Array.from({ length: 15 }, (_, i) => ({ ...shift, id: String(i), date: back(i + 3) }));
  await company(page, "operator", [...every, { ...shift, id: "y", date: back(1) }]);
  await page.goto("/#data");
  const ask = page.getByRole("region", { name: "Невъведени смени" });
  const label = `${back(2).slice(8)}.${back(2).slice(5, 7)} · Смяна A`;
  await expect(ask).toContainText("Една смяна не е въведена");
  await ask.getByRole("button", { name: label }).click();
  await expect(page.locator(".shift-when")).toContainText(label.slice(0, 5));
  // Leaving the page is the end of that wish: next time the form offers today again.
  await page.goto("/#analytics");
  await expect(page.locator(".shift-when")).toHaveCount(0);
  await page.goto("/#data");
  await expect(page.locator(".shift-when")).toBeVisible();
  await expect(page.locator(".shift-when")).not.toContainText(label.slice(0, 5));
  await ask.getByRole("button", { name: "Не сме работили" }).click();
  await expect(ask).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Произведени", { exact: true })).toBeVisible();
  await expect(ask).toHaveCount(0);
});

test("the QR sheet leads a signed-out phone through sign-in to the shift form", async ({ page }) => {
  await company(page, "administrator");
  await page.goto("/#team");
  await page.getByRole("button", { name: /QR код за смените/ }).click();
  await expect(page.getByRole("img", { name: /Лист с QR код/ })).toBeVisible();
  const link = await page.getByRole("link", { name: "Отвори формата за смяна" }).getAttribute("href");
  expect(link).toMatch(new RegExp(`/#data\\?workspace=${workspace}$`));
  await company(page, "operator");
  await page.addInitScript(() => localStorage.removeItem("sb-idlrxntzoposgxkbuknl-auth-token"));
  await page.goto(link!);
  await page.getByLabel("Имейл", { exact: true }).fill("test@example.invalid");
  await page.getByLabel("Парола", { exact: true }).fill("oldpass");
  await page.getByRole("button", { name: "Влез в FactoryMind" }).click();
  await expect(page.getByLabel("Произведени", { exact: true })).toBeVisible();
});

test("a second record for the same shift is saved only after a yes, and a refusal keeps the numbers", async ({ page }) => {
  const { sent } = await company(page, "operator");
  await page.route("**/rest/v1/rpc/add_shift", (r) => {
    const body = r.request().postDataJSON();
    sent.push(body);
    return body.p_again
      ? r.fulfill({ status: 403, json: { code: "42501", message: "Business member required" } })
      : r.fulfill({ status: 409, json: { code: "23505", message: "Shift exists" } });
  });
  await page.goto("/#data");
  await page.getByLabel("Произведени", { exact: true }).fill("4600");
  let asked = 0;
  page.on("dialog", (d) => (++asked === 1 ? d.dismiss() : d.accept()));
  await page.getByRole("button", { name: "Запази", exact: true }).click();
  await expect.poll(() => asked).toBe(1);
  await expect(page.getByLabel("Произведени", { exact: true })).toHaveValue("4600");
  await page.getByRole("button", { name: "Запази", exact: true }).click();
  await expect(page.getByText("Нямате достъп до тази фабрика.", { exact: false })).toBeVisible();
  expect(sent.map((b) => b.p_again)).toEqual([false, false, true]);
  await expect(page.getByLabel("Произведени", { exact: true })).toHaveValue("4600");
});

test("an administrator takes one wrong shift out, but not the only one", async ({ page }) => {
  const wrong = { ...shift, id: "2", date: "2026-12-11", total: 45, good: 45 };
  const { row } = await company(page, "administrator", [shift, wrong]);
  page.on("dialog", (d) => d.accept());
  await page.goto("/#data");
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  await page.locator(".saved-row", { hasText: "11.12.2026" }).click();
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.getByText("Изтрита смяна: 11.12.2026", { exact: false })).toBeVisible();
  await expect(page.locator(".saved-row")).toHaveCount(1);
  expect(row.csv_files.beforeOee.text).toContain("12/10/2026");
  expect(row.csv_files.beforeOee.text).not.toContain("12/11/2026");
  await page.locator(".saved-row").click();
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.getByText("Това е единствената смяна за периода.", { exact: false })).toBeVisible();
  expect(row.revision).toBe(2);
});

test("on a phone the overview answers on the first screen: efficiency, the biggest loss, what to do", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await company(page, "administrator");
  await page.goto("/#overview");
  const answer = page.getByRole("region", { name: "Къде губите" });
  // 4400 good of the 4800 possible: 20 of 480 minutes stood still, 100 of 4500 were scrapped.
  await expect(answer.getByText("91,7%", { exact: true })).toBeInViewport();
  await expect(answer.getByRole("heading", { name: "Престой" })).toBeInViewport();
  // No recorded causes yet, so the way forward is to record them.
  await expect(answer.getByRole("button", { name: "Запиши престоите" })).toBeInViewport({ ratio: 1 });
  await answer.getByRole("button", { name: "Запиши престоите" }).click();
  await expect(page).toHaveURL(/#data$/);
});

test("dates chosen on another page stay in sight on the overview", async ({ page }) => {
  await company(page, "administrator");
  await page.goto("/#analytics");
  await page.getByLabel("Начална дата").fill("2027-01-01");
  await page.evaluate(() => { location.hash = "overview"; });
  await expect(page.getByRole("button", { name: "Скрий подробностите" })).toBeVisible();
  await page.getByRole("button", { name: "Изчисти датите" }).click();
  await expect(page.getByRole("region", { name: "Къде губите" })).toContainText("Ефективност");
});

test("shift B is saved even when it made exactly as much as shift A", async ({ page }) => {
  const { row } = await company(page, "administrator");
  page.on("dialog", (d) => d.accept());
  await page.goto("/#data");
  await page.getByLabel("Дата · смяна 1").fill(shift.date);
  await page.getByLabel("Смяна · смяна 1", { exact: true }).selectOption("B");
  await page.getByLabel("Произведени общо · смяна 1").fill(String(shift.total));
  await page.getByLabel("Годни · смяна 1").fill(String(shift.good));
  await page.getByLabel("Непланиран престой · смяна 1").fill(String(shift.unplannedStopMinutes));
  await page.getByRole("button", { name: "Провери и добави смените" }).click();
  await expect(page.getByText("Добавени смени: 1.")).toBeVisible();
  expect(row.csv_files.beforeOee.text).toMatch(/Смяна A\r\n.*Смяна B\r\n$/);
});

test("a shift whose answer got lost on the way shows up after the second try", async ({ page }) => {
  const { row } = await company(page, "operator");
  let tries = 0;
  await page.route("**/rest/v1/rpc/add_shift", (r) => {
    // As in public.add_shift: the first call saves, a repeat adds nothing and tells the revision.
    if (++tries > 1) return r.fulfill({ json: { added: false, files: {}, revision: row.revision } });
    row.csv_files.beforeOee.text = shiftsCsv([shift, { ...shift, id: "2", date: "2026-12-11", total: 4600, good: 4600, unplannedStopMinutes: null }]);
    row.revision++;
    return r.abort();
  });
  await page.goto("/#data");
  await page.getByLabel("Произведени", { exact: true }).fill("4600");
  const save = page.getByRole("button", { name: "Запази", exact: true });
  await save.click();
  await expect(page.getByText("Смяната не се записа.", { exact: false })).toBeVisible();
  await save.click();
  await expect(page.getByText("Тази смяна вече е записана със същите числа.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  await expect(page.locator(".saved-row")).toHaveCount(2);
});

test("a shift saved after a colleague's change brings that change along", async ({ page }) => {
  const { row } = await company(page, "operator");
  await page.goto("/#data");
  await page.getByLabel("Произведени", { exact: true }).fill("4600");
  row.profile = { ...row.profile, name: "Ново стъкло АД" };
  row.revision++;
  await page.getByRole("button", { name: "Запази", exact: true }).click();
  await expect(page.getByText("Записано:", { exact: false })).toBeVisible();
  await expect(page.locator(".business-context")).toContainText("Ново стъкло АД");
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  await expect(page.locator(".saved-row")).toHaveCount(2);
});

test("a colleague's shift arriving meanwhile leaves the date and the stop that were already chosen", async ({ page }) => {
  const { row, sent } = await company(page, "operator");
  await page.goto("/#data");
  const colleague = async (date: string) => {
    row.csv_files.beforeOee.text += shiftsCsv([{ ...shift, date }]).split("\r\n")[1] + "\r\n";
    row.revision++;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  };
  const saved = page.getByRole("button", { name: /Вече записани смени/ });
  await page.locator(".shift-when").click();
  await page.getByLabel("Дата", { exact: true }).fill("2026-12-05");
  await page.getByLabel("Престой", { exact: true }).fill("15");
  await colleague("2026-12-11");
  await expect(saved).toContainText("2");
  await expect(page.getByLabel("Дата", { exact: true })).toHaveValue("2026-12-05");
  await page.getByLabel("Произведени", { exact: true }).fill("4600");
  await page.getByRole("button", { name: "Запази", exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  // The field keeps its own text, so only what is sent proves that nothing was lost.
  expect(sent[0]).toMatchObject({ p_date: "2026-12-05", p_total: 4600, p_stop_minutes: 15 });
});

for (const periods of [1, 2]) test(`on a phone the saved shifts show their efficiency without a sideways scroll, and the pieces when opened, periods: ${periods}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const { row: firm } = await company(page, "administrator");
  firm.csv_files.beforeOee.text = `${firm.csv_files.beforeOee.text.trimEnd()} · Георги Петров-Димитров\r\n`;
  if (periods === 2) Object.assign(firm.csv_files, { afterOee: { name: "после.csv", text: shiftsCsv([{ ...shift, date: "2026-11-02" }]) } });
  await page.goto("/#data");
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  const row = page.locator(".saved-row", { hasText: "Георги Петров-Димитров" });
  await expect(page.locator(".saved-row")).toHaveCount(periods);
  await expect(row.locator(".narrow-only")).toHaveText(periods === 2 ? ["Основен"] : []);
  // Not under the save bar, which stays at the bottom of the screen.
  await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(row.locator("td", { hasText: "%" })).toBeInViewport({ ratio: 1 });
  const fits = async () => {
    const [table, box] = [await page.locator(".saved-shifts table").boundingBox(), await page.locator(".saved-shifts").boundingBox()];
    expect(table!.width).toBeLessThanOrEqual(box!.width + 1);
    expect(box!.x + box!.width).toBeLessThan(360);
    // Whole words, not a letter on a line.
    expect((await row.locator("td").nth(1).boundingBox())!.width).toBeGreaterThan(70);
  };
  await fits();
  await row.click();
  await expect(page.locator(".saved-detail-grid")).toContainText("Произведени");
  await expect(page.locator(".saved-detail-grid")).toContainText("Годни");
  // After the row has unfolded.
  await expect(page.getByRole("button", { name: "Изтрий смяната" })).toBeInViewport({ ratio: 1 });
  await fits();
  await expect(page.getByRole("button", { name: "Изтрий смяната" })).toBeInViewport({ ratio: 1 });
  // The mark of the first way stands beside its title.
  const mark = await page.locator(".entry-choice .badge").boundingBox(),
    title = await page.locator(".entry-choice strong").first().evaluate((el) => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getBoundingClientRect().right;
    });
  expect(mark!.x).toBeGreaterThanOrEqual(title);
});

test("every saved shift can be reached, and taking one out does not open the next", async ({ page }) => {
  const day = (i: number) => new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
  const { row } = await company(page, "administrator", Array.from({ length: 62 }, (_, i) => ({ ...shift, id: `${i}`, date: day(i), total: 4500 + i, good: 4400 })));
  page.on("dialog", (d) => d.accept());
  await page.goto("/#data");
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  await expect(page.locator(".saved-row")).toHaveCount(60);
  await page.locator(".saved-row", { hasText: "10.10.2026" }).click();
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.getByText("Изтрита смяна: 10.10.2026", { exact: false })).toBeVisible();
  await expect(page.locator(".saved-detail")).toHaveCount(0);
  await page.getByRole("button", { name: "Покажи още смени" }).click();
  await expect(page.locator(".saved-row")).toHaveCount(61);
  await page.locator(".saved-row", { hasText: "01.09.2026" }).click();
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.locator(".saved-row")).toHaveCount(60);
  expect(row.csv_files.beforeOee.text).not.toContain("9/1/2026");
});

test("a change the server refuses leaves no version that never was, and versions carry a readable date", async ({ page }) => {
  const wrong = { ...shift, id: "2", date: "2026-12-11", total: 45, good: 45 };
  const { row } = await company(page, "administrator", [shift, wrong]);
  page.on("dialog", (d) => d.accept());
  let refuse = true;
  await page.route("**/rest/v1/rpc/save_business", (r) => {
    if (refuse) return r.fulfill({ status: 500, json: { code: "57014", message: "canceling statement due to statement timeout" } });
    row.csv_files = r.request().postDataJSON().p_csv_files;
    return r.fulfill({ json: ++row.revision });
  });
  await page.goto("/#data");
  await page.getByRole("button", { name: /Вече записани смени/ }).click();
  await page.locator(".saved-row", { hasText: "11.12.2026" }).click();
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.getByText("Сървърът не отговори навреме. Опитайте отново.")).toBeVisible();
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.getByRole("button", { name: "Изтрий смяната" })).toBeEnabled();
  refuse = false;
  await page.getByRole("button", { name: "Изтрий смяната" }).click();
  await expect(page.getByText("Изтрита смяна: 11.12.2026", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Архив на версиите/ }).click();
  const versions = page.locator(".am-record").filter({ has: page.getByRole("button", { name: "Активирай версията" }) });
  // What was active before, and what is active now. Nothing from the two refused tries.
  await expect(versions).toHaveCount(2);
  await expect(versions.first()).toContainText("Без смяна: 11.12.2026");
  await expect(versions.first()).not.toContainText(/\d{4}-\d{2}-\d{2}T/);
});

test("a file saved by a Bulgarian Excel keeps its Cyrillic", async ({ page }) => {
  await company(page, "administrator");
  const letters = new TextDecoder("windows-1251").decode(Uint8Array.from({ length: 256 }, (_, i) => i));
  const buffer = Buffer.from(
    [...'Date;Productcode;StopGroup;Stop;StopType;StopLocation;ExtraText;StopStartTime;StopEndTime;StopDuration(min)\r\n12/10/26;Буркани;Механични;Скъсан ремък;Unplanned;Пещ 1;бележка;2026-12-10 08:00;2026-12-10 08:20;20\r\n'].map((c) => letters.indexOf(c)),
  );
  await page.goto("/#data");
  await page.getByRole("button", { name: "CSV файлове: проверка, произход и история" }).click();
  await page.getByLabel("Схема на CSV", { exact: true }).selectOption("downtime");
  await page.locator(".upload-zone input[type=file]").setInputFiles({ name: "престои.csv", mimeType: "text/csv", buffer });
  await expect(page.getByRole("cell", { name: "Скъсан ремък", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Пещ 1", exact: true })).toBeVisible();
});
