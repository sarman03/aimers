import { expect, test } from "@playwright/test";
import { SMOKE_ROUTES } from "./routes";

for (const route of SMOKE_ROUTES) {
  test(`${route.path} renders with its heading`, async ({ page }) => {
    const res = await page.goto(route.path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(route.heading);
  });
}

test("unknown pages return 404", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/page not found/i);
});
