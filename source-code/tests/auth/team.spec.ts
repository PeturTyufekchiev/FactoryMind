import { expect, test, type Page } from "@playwright/test";
import { mockOperator, workspaceIds } from "./fixtures";

const me = "00000000-0000-4000-a000-000000000099";
async function openTeam(page: Page) {
  const members = [
    { user_id: "u-1", display_name: "Мария Петрова", role: "operator" },
    { user_id: me, display_name: "Test administrator", role: "administrator" },
    { user_id: "u-2", display_name: "Иван Колев", role: "editor" },
  ];
  let requests = [
    { user_id: "u-3", display_name: "Елена Ганева", email: "elena@example.invalid" },
  ];
  const invites: { email: string; role: string }[] = [];
  await mockOperator(page, "administrator");
  const rpc = (name: string, reply: (body: Record<string, string>) => unknown) =>
    page.route(`**/rest/v1/rpc/${name}`, (r) =>
      r.fulfill({ json: reply(r.request().postDataJSON()) ?? null }),
    );
  await rpc("list_business_members", () => members);
  await rpc("list_business_member_photos", () => []);
  await rpc("list_business_join_requests", () => requests);
  await rpc("review_business_join_request", (body) => {
    requests = [];
    members.push({
      user_id: body.p_user,
      display_name: "Елена Ганева",
      role: "operator",
    });
  });
  await rpc("set_business_member_role", (body) => {
    members.find((m) => m.user_id === body.p_user)!.role = body.p_role;
  });
  await rpc("add_business_member", (body) => {
    invites.push({ email: body.p_email, role: body.p_role });
    return "pending_registration";
  });
  await rpc("remove_business_member", (body) => {
    members.splice(members.findIndex((m) => m.user_id === body.p_user), 1);
  });
  await rpc("cancel_business_invite", (body) => {
    invites.splice(invites.findIndex((i) => i.email === body.p_email), 1);
  });
  await page.route("**/rest/v1/business_invites*", (r) =>
    r.fulfill({ json: invites }),
  );
  await page.goto("/#team");
  return page.locator(".team-circle");
}

test("a circle opens its person, and another role shows what it changes before it is saved", async ({
  page,
}) => {
  const circles = await openTeam(page);
  // The most access first, then whoever waits outside, then the way in for a new person.
  await expect(circles).toHaveCount(4);
  await expect(circles.first()).toContainText("Test administrator");
  await expect(circles.last()).toContainText("Добави член");

  await circles.first().click();
  const card = page.getByRole("dialog");
  await expect(card).toContainText("Това сте вие.");
  await expect(card.getByRole("button", { name: "Оператор" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);

  const maria = circles.filter({ hasText: "Мария Петрова" });
  await maria.click();
  await expect(card.getByRole("button", { name: "Изберете друга роля" })).toBeDisabled();
  // Every role lists the same abilities, so the window never changes its size.
  await page.waitForTimeout(600);
  const size = async () => {
    const { width, height } = (await card.boundingBox())!;
    return [Math.round(width), Math.round(height)];
  };
  const before = await size();
  for (const role of ["Администратор", "Редактор"]) {
    await card.getByRole("button", { name: role, exact: true }).click();
    await expect(card).toContainText(`Оператор → ${role}`);
    expect(await size()).toEqual(before);
  }
  await expect(card.locator(".ability-list .gained")).toHaveCount(3);
  await expect(maria).toContainText("Оператор");
  const hold = card.getByRole("button", { name: "Задръжте за потвърждение" });
  // Letting go early drains the glass and saves nothing.
  await hold.click({ delay: 700 });
  await expect(card.locator(".gh-info")).toContainText("0%");
  await expect(card).toContainText("Оператор → Редактор");
  await hold.click({ delay: 3000 });
  await expect(card).toHaveCount(0);
  await expect(maria).toContainText("Редактор");
  await expect(page.getByRole("status")).toContainText("Ролята е обновена.");
});

test("a request is approved in one click and an invitation is ready to send", async ({
  page,
}) => {
  const circles = await openTeam(page);
  await page.getByRole("button", { name: "Одобри", exact: true }).click();
  await expect(circles.filter({ hasText: "Елена Ганева" })).toBeVisible();
  await expect(page.locator(".team-requests")).toHaveCount(0);

  await page.getByRole("button", { name: "Добави член", exact: true }).click();
  await page.getByLabel("Имейл на член").fill("nov@example.invalid");
  await page.keyboard.press("Enter");
  const text = page.locator(".invite-text");
  await expect(text).toContainText("nov@example.invalid");
  await expect(text).toContainText(workspaceIds["heavy-clay"]);
  await page.keyboard.press("Escape");
  // The same text stays one click away while the person has not come in.
  await circles.filter({ hasText: "nov@example.invalid" }).click();
  await expect(text).toContainText("nov@example.invalid");
});

test("people on their way are not an empty team, and a request someone else answered leaves with the reason", async ({
  page,
}) => {
  const circles = await openTeam(page);
  await expect(circles).toHaveCount(4);
  let letIn: () => void = () => {};
  const held = new Promise<void>((open) => (letIn = open));
  await page.route("**/rest/v1/rpc/list_business_members", async (r) => {
    await held;
    return r.fallback();
  });
  await page.reload();
  await expect(page.locator(".team-waiting")).toHaveCount(3);
  letIn();
  await expect(page.locator(".team-waiting")).toHaveCount(0);
  await expect(circles).toHaveCount(4);

  await page.route("**/rest/v1/rpc/review_business_join_request", (r) =>
    r.fulfill({ status: 400, json: { code: "P0001", message: "Pending request not found" } }),
  );
  await page.route("**/rest/v1/rpc/list_business_join_requests", (r) => r.fulfill({ json: [] }));
  await page.getByRole("button", { name: "Одобри", exact: true }).click();
  await expect(page.locator(".team-requests")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveText("Заявката вече е прегледана.");
  await expect(page.getByRole("alert")).toBeInViewport();
});

test("a refused role change is explained inside the card", async ({ page }) => {
  const circles = await openTeam(page);
  await page.route("**/rest/v1/rpc/set_business_member_role", (r) =>
    r.fulfill({
      status: 403,
      json: { code: "42501", message: "Cannot change own role or the workspace owner" },
    }),
  );
  await circles.filter({ hasText: "Иван Колев" }).click();
  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "Оператор", exact: true }).click();
  await expect(card.locator(".ability-list .lost")).toHaveCount(3);
  // Held from the keyboard; the refusal empties the glass again.
  await card.getByRole("button", { name: "Задръжте за потвърждение" }).focus();
  await page.keyboard.down("Space");
  await expect(card.getByRole("alert")).toContainText("ролята на собственика");
  await page.keyboard.up("Space");
  await expect(card.locator(".gh-info")).toContainText("0%");
  await page.keyboard.press("Escape");
  await expect(page.getByText("ролята на собственика")).toHaveCount(0);
});

test("a person is removed only after a hold, and leaves the list when the window closes by itself", async ({ page }) => {
  const circles = await openTeam(page);
  const ivan = circles.filter({ hasText: "Иван Колев" });
  await ivan.click();
  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "Премахни от фабриката" }).click();
  await expect(card).toContainText("Достъпът спира веднага.");
  await card.getByRole("button", { name: "Назад", exact: true }).click();
  await expect(card.getByRole("button", { name: "Изберете друга роля" })).toBeVisible();
  await card.getByRole("button", { name: "Премахни от фабриката" }).click();
  const hold = card.getByRole("button", { name: "Задръжте за премахване" });
  await hold.click({ delay: 600 });
  await expect(card.locator(".gh-info")).toContainText("0%");
  await expect(ivan).toHaveCount(1);
  await hold.click({ delay: 3000 });
  // Nobody goes back to choosing a role for someone who is already out.
  await expect(card.getByRole("button", { name: "Назад", exact: true })).toBeDisabled();
  await expect(card).toHaveCount(0);
  await expect(ivan).toHaveCount(0);
  await expect(circles).toHaveCount(3);
  await expect(page.getByRole("status")).toContainText("Човекът вече няма достъп до фабриката.");
});

test("a refused removal is explained in the card and the person stays", async ({ page }) => {
  const circles = await openTeam(page);
  await page.route("**/rest/v1/rpc/remove_business_member", (r) =>
    r.fulfill({ status: 403, json: { code: "42501", message: "Portfolio roles are managed separately" } }),
  );
  const ivan = circles.filter({ hasText: "Иван Колев" });
  await ivan.click();
  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: "Премахни от фабриката" }).click();
  await card.getByRole("button", { name: "Задръжте за премахване" }).click({ delay: 3000 });
  await expect(card.getByRole("alert")).toContainText("всички фабрики на собственика");
  await page.keyboard.press("Escape");
  await expect(ivan).toHaveCount(1);
});

test("the owner is named and cannot be removed, nor can you remove yourself", async ({ page }) => {
  const circles = await openTeam(page);
  await page.route(/business_workspaces\?select=owner_id/, (r) => r.fulfill({ json: [{ owner_id: "u-2" }] }));
  await page.reload();
  await expect(circles.filter({ hasText: "Иван Колев" })).toContainText("Собственик");
  const card = page.getByRole("dialog");
  for (const name of ["Иван Колев", "Test administrator"]) {
    await circles.filter({ hasText: name }).click();
    await expect(card).toContainText(name);
    await expect(card.getByRole("button", { name: "Премахни от фабриката" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
  }
});

test("an invitation is taken back from its own window; one already used says so", async ({ page }) => {
  const circles = await openTeam(page);
  await circles.last().click();
  await page.getByLabel("Имейл на член").fill("nov@example.invalid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Изпратете тази покана" })).toBeVisible();
  await page.keyboard.press("Escape");
  const waiting = circles.filter({ hasText: "nov@example.invalid" });
  const card = page.getByRole("dialog");
  await expect(card).toHaveCount(0);
  await page.route("**/rest/v1/rpc/cancel_business_invite", (r) =>
    r.fulfill({ status: 400, json: { code: "P0001", message: "Invitation not found" } }),
  );
  await waiting.click();
  await card.getByRole("button", { name: "Отмени поканата" }).click();
  await expect(card.getByRole("alert")).toHaveText("Тази покана вече е използвана или отменена.");
  await page.unroute("**/rest/v1/rpc/cancel_business_invite");
  await page.route("**/rest/v1/rpc/cancel_business_invite", async (r) => {
    await page.route("**/rest/v1/business_invites*", (list) => list.fulfill({ json: [] }));
    await r.fulfill({ status: 204, body: "" });
  });
  await card.getByRole("button", { name: "Отмени поканата" }).click();
  await expect(card).toHaveCount(0);
  await expect(waiting).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Поканата е отменена.");
});

test("adding someone who is already in the team says that nothing changed", async ({ page }) => {
  const circles = await openTeam(page);
  await page.route("**/rest/v1/rpc/add_business_member", (r) => r.fulfill({ json: "member_added" }));
  await circles.last().click();
  await page.getByLabel("Имейл на член").fill("maria@example.invalid");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/вече е в екипа и ролята му не е променена/)).toBeVisible();
  await expect(circles).toHaveCount(4);
});

for (const width of [1440, 390])
  test(`the team fits ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const circles = await openTeam(page);
    await expect(circles).toHaveCount(4);
    const spill = () =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(await spill()).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: test.info().outputPath("team.png"),
      fullPage: true,
      animations: "disabled",
    });
    await circles.filter({ hasText: "Иван Колев" }).click();
    await page.waitForTimeout(600);
    await page.screenshot({
      path: test.info().outputPath("card.png"),
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await circles.last().click();
    await page.getByLabel("Имейл на член").fill("nov@example.invalid");
    await page.keyboard.press("Enter");
    await expect(page.locator(".invite-text")).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: test.info().outputPath("invite.png"),
      animations: "disabled",
    });
  });

test("the notice about a changed role is confirmed to the server, so it comes only once", async ({ page }) => {
  let waiting = [
    { id: "n-1", workspace_name: "Стъкло АД", old_role: "operator", new_role: "editor", changed_by_name: "Мария Петрова" },
  ];
  await mockOperator(page, "editor");
  await page.route("**/rest/v1/rpc/my_role_notices", (r) => r.fulfill({ json: waiting }));
  await page.route("**/rest/v1/rpc/acknowledge_role_notice", (r) => {
    waiting = waiting.filter((n) => n.id !== r.request().postDataJSON().p_notice);
    return r.fulfill({ status: 204, body: "" });
  });
  await page.reload();
  const notice = page.getByRole("dialog", { name: "Имате нова роля" });
  await notice.getByRole("button", { name: "Разбрах", exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect.poll(() => waiting.length).toBe(0);
  await page.reload();
  await expect(page.locator(".app-shell")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(notice).toHaveCount(0);
});

test("the answer to a proposal comes after the role notice, one at a time and once", async ({ page }) => {
  let answers = [
    { id: "a-1", workspace_id: "w", workspace_name: "Стъкло АД", kind: "baseline", approved: true },
    { id: "a-2", workspace_id: "w", workspace_name: "Стъкло АД", kind: "profile", approved: false },
  ];
  await mockOperator(page, "editor");
  await page.route("**/rest/v1/rpc/my_role_notices", (r) =>
    r.fulfill({ json: [{ id: "n-1", workspace_name: "Стъкло АД", old_role: "operator", new_role: "editor", changed_by_name: "" }] }),
  );
  await page.route("**/rest/v1/rpc/acknowledge_role_notice", (r) => r.fulfill({ status: 204, body: "" }));
  await page.route("**/rest/v1/rpc/my_proposal_answers", (r) => r.fulfill({ json: answers }));
  await page.route("**/rest/v1/rpc/acknowledge_proposal_answer", (r) => {
    answers = answers.filter((a) => a.id !== r.request().postDataJSON().p_id);
    return r.fulfill({ status: 204, body: "" });
  });
  await page.reload();
  const open = page.locator("dialog.role-notice[open]");
  for (const title of ["Имате нова роля", "Предложението ви е одобрено", "Предложението ви е отказано"]) {
    await expect(open).toHaveCount(1);
    await expect(open.getByRole("heading", { level: 2 })).toHaveText(title);
    await open.getByRole("button", { name: "Разбрах", exact: true }).click();
  }
  await expect(open).toHaveCount(0);
  await expect.poll(() => answers.length).toBe(0);
});

test("quick search understands the words of the chosen language", async ({ page }) => {
  await mockOperator(page, "administrator");
  await page.evaluate(() => localStorage.setItem("factorymind.language", "en"));
  await page.reload();
  await expect(page.locator(".app-shell")).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Quick search" });
  for (const word of ["Settings", "Factory simulator", "Настройки"]) {
    await search.getByRole("textbox").fill(word);
    await expect(search.getByRole("option").first()).toBeVisible();
  }
});

test("requests for access that do not load are told, and the refresh clears it", async ({ page }) => {
  await openTeam(page);
  let down = true;
  await page.route("**/rest/v1/rpc/list_business_join_requests", (r) =>
    down ? r.fulfill({ status: 500, json: { code: "XX000", message: "no" } }) : r.fallback(),
  );
  await page.reload();
  const told = page.getByText("Екипът не се зареди.");
  await expect(told).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "Обнови екипа и заявките" }).click();
  await expect(page.locator(".team-request")).toContainText("Елена Ганева");
  await expect(told).toHaveCount(0);
});
