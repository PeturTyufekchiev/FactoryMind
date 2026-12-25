import { test, expect } from "@playwright/test";
import { companies, mockOperator } from "./fixtures";
test("the owner's console fits a narrow phone and approves a company from it", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await mockOperator(page);
  let status = "pending";
  const reviews: unknown[] = [];
  await page.route("**/rest/v1/rpc/my_business_access*", (r) => r.fulfill({ json: [] }));
  await page.route("**/rest/v1/business_workspaces*", (r) => companies(r, []));
  await page.route("**/rest/v1/rpc/am_platform_owner*", (r) => r.fulfill({ json: true }));
  await page.route("**/rest/v1/rpc/platform_activity*", (r) => r.fulfill({ json: [] }));
  await page.route("**/rest/v1/rpc/platform_workspaces*", (r) =>
    r.fulfill({
      json: [
        {
          workspace_id: "00000000-0000-4000-a000-000000000031",
          name: "Стъкло и алуминиеви профили ООД",
          sector: "Производство",
          product: "Буркани",
          description: null,
          status,
          note: null,
          owner_email: "stoyan.aleksandrov.proizvodstvo@example.invalid",
          owner_name: "Стоян Александров",
          members: 1,
          submitted_at: "2026-12-20T08:00:00Z",
          reviewed_at: null,
        },
      ],
    }),
  );
  await page.route("**/rest/v1/rpc/review_workspace*", (r) => {
    reviews.push(r.request().postDataJSON());
    status = "approved";
    return r.fulfill({ status: 204 });
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Стъкло и алуминиеви профили ООД" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole("button", { name: "Одобри", exact: true }).click();
  await expect.poll(() => reviews.length).toBe(1);
  expect(reviews[0]).toMatchObject({ p_approve: true });
});
