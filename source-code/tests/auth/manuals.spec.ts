import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { companies, mockOperator } from "./fixtures";
function textPdf() {
  const stream = "BT /F1 12 Tf 40 720 Td (TEST-E1 operator manual) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((o) => String(o).padStart(10, "0") + " 00000 n ")
    .join(
      "\n",
    )}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}
test("generic warning shows on each visit until the user opts out for these machines", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockOperator(page, "administrator", undefined, false);
  await page.goto("/#simulator");
  const dialog = page.getByRole("dialog", { name: "Използвате базови машини" });
  await expect(dialog).toBeVisible();
  await dialog.screenshot({
    path: test.info().outputPath("generic-warning.png"),
    animations: "disabled",
  });
  // Escape counts as reading it, but only for this visit.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel("Не показвай повече за тези машини", { exact: true })
    .check();
  await dialog
    .getByRole("button", {
      name: "Разбрах, използвам базови машини",
      exact: true,
    })
    .click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Пауза", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Старт", exact: true }),
  ).toBeVisible();
  await expect(dialog).toHaveCount(0);
});
test("editor uploads PDF, operator library metadata and exact model gate use the shared workspace", async ({
  page,
}) => {
  await mockOperator(page, "editor");
  const profile = JSON.parse(
    readFileSync(
      new URL(
        "../../public/data/lumos-led/factory.lumos-led.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const workspace = "00000000-0000-4000-a000-000000000088";
  const machine = profile.baseline.machines[0];
  machine.equipmentMode = "exact";
  machine.manufacturer = "Maker";
  machine.model = "M1";
  let uploaded = false;
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [{ id: workspace, profile, csv_files: {}, revision: 1 }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({ json: [{ workspace_id: workspace, role: "editor" }] }),
  );
  await page.route("**/rest/v1/machine_manuals*", (r) =>
    r.fulfill({
      json:
        new URL(r.request().url()).searchParams.get("select") === "content"
          ? { content: Buffer.from("%PDF-1.4 Test fixture").toString("base64") }
          : uploaded
            ? [
                {
                  id: "document-1",
                  machine_id: machine.id,
                  title: "manual.pdf",
                  manufacturer: "Maker",
                  model: "M1",
                  size_bytes: 20,
                },
              ]
            : [],
    }),
  );
  await page.route("**/rest/v1/rpc/save_machine_manual", async (r) => {
    const body = r.request().postDataJSON();
    expect(body.p_workspace).toBe(workspace);
    expect(body.p_machine).toBe(machine.id);
    expect(Buffer.from(body.p_content, "base64").toString()).toContain("%PDF-");
    uploaded = true;
    await r.fulfill({ json: "document-1" });
  });
  let indexed = false;
  await page.route("**/rest/v1/rpc/describe_machine_manual", async (r) => {
    const body = r.request().postDataJSON();
    expect(body.p_pages[0].page).toBe(1);
    expect(body.p_pages[0].text).toContain("TEST-E1 operator manual");
    indexed = true;
    await r.fulfill({ json: null });
  });
  await page.reload();
  await expect(page.locator(".business-context")).toContainText("Lumos Auto");
  await page.goto("/#simulator");
  await expect(page.getByRole("dialog")).toContainText("Нужно е ръководство");
  await page
    .getByRole("button", { name: "Към настройките на машините" })
    .click();
  await page
    .getByLabel(`Ръководство за ${machine.id}`, { exact: true })
    .setInputFiles({
      name: "bad.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("not a pdf"),
    });
  await expect(page.getByRole("alert")).toContainText("PDF");
  expect(uploaded).toBe(false);
  await page
    .getByLabel(`Ръководство за ${machine.id}`, { exact: true })
    .setInputFiles({
      name: "manual.pdf",
      mimeType: "application/pdf",
      buffer: textPdf(),
    });
  await expect.poll(() => uploaded).toBe(true);
  await expect.poll(() => indexed).toBe(true);
  await expect(page.locator(".machine-manuals").first()).toContainText(
    "manual.pdf",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ).catch(() => undefined),
  );
  await page
    .locator(".machine-manuals")
    .first()
    .screenshot({
      path: test.info().outputPath("manual-library.png"),
      animations: "disabled",
    });
  const downloadPromise = page.waitForEvent("download");
  await page
    .locator(".machine-manuals")
    .first()
    .getByRole("button", { name: "Изтегли", exact: true })
    .click();
  expect((await downloadPromise).suggestedFilename()).toBe("manual.pdf");
  // The document opens under its own row, and the same button closes it.
  const library = page.locator(".machine-manuals").first();
  await library.getByRole("button", { name: "Преглед PDF", exact: true }).click();
  await expect(library.locator(".manual-row + .pdf-preview")).toBeVisible();
  await library.getByRole("button", { name: "Затвори PDF", exact: true }).click();
  await expect(library.locator(".pdf-preview")).toHaveCount(0);
  await page.goto("/#simulator");
  await expect(
    page.getByRole("button", { name: "Старт", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Старт", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Пауза", exact: true }),
  ).toBeVisible();
});

test("a list that has not arrived is not an empty one, and a half-saved document says what is missing", async ({ page }) => {
  await mockOperator(page, "editor");
  const workspace = "00000000-0000-4000-a000-000000000088";
  const profile = JSON.parse(
    readFileSync(new URL("../../public/data/lumos-led/factory.lumos-led.json", import.meta.url), "utf8"),
  );
  const machine = profile.baseline.machines[0];
  await page.route("**/rest/v1/business_workspaces*", (r) =>
    companies(r, [{ id: workspace, profile, csv_files: {}, revision: 1 }]),
  );
  await page.route("**/rest/v1/rpc/my_business_access", (r) =>
    r.fulfill({ json: [{ workspace_id: workspace, role: "editor" }] }),
  );
  let answer = () => {};
  const arrives = new Promise<void>((done) => (answer = done));
  let uploaded = false;
  await page.route("**/rest/v1/machine_manuals*", async (r) => {
    await arrives;
    await r.fulfill({
      json: uploaded
        ? [{ id: "document-1", machine_id: machine.id, title: "manual.pdf", manufacturer: "", model: "", size_bytes: 20 }]
        : [],
    });
  });
  await page.route("**/rest/v1/rpc/save_machine_manual", async (r) => {
    uploaded = true;
    await r.fulfill({ json: "document-1" });
  });
  await page.route("**/rest/v1/rpc/describe_machine_manual", (r) =>
    r.fulfill({ status: 500, json: { code: "XX000", message: "no" } }),
  );
  await page.goto("/?fresh#settings");
  await page.getByRole("button", { name: "Линия", exact: true }).click();
  await page.getByRole("button", { name: /^Ръководства и документи/ }).first().click();
  const library = page.locator(".machine-manuals").first();
  await expect(library.getByText("Ръководства от вашия екип")).toBeVisible();
  await expect(library.locator(".manual-empty")).toHaveCount(0);
  answer();
  await expect(library.locator(".manual-empty")).toBeVisible();
  await library.getByLabel("Версия", { exact: false }).first().fill("2.1");
  await page
    .getByLabel(`Ръководство за ${machine.id}`, { exact: true })
    .setInputFiles({ name: "manual.pdf", mimeType: "application/pdf", buffer: textPdf() });
  await expect(library.getByRole("alert")).toContainText("Файлът е качен, но");
  await expect(library.getByText("manual.pdf")).toBeVisible();
  await expect(library.getByLabel("Версия", { exact: false }).first()).toHaveValue("2.1");
});
