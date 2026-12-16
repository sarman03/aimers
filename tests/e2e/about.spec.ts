import { expect, test } from "@playwright/test";

test("About page includes the faculty section", async ({ page }) => {
  await page.goto("/about");
  const section = page.locator("#faculty");
  await expect(section.getByRole("heading", { level: 2, name: "Our faculty" })).toBeVisible();
  await expect(section.getByRole("link", { name: /Armaan Sood/ })).toHaveAttribute("href", "/faculty/armaan-sood");
});

test("/faculty redirects to the faculty section of About", async ({ page }) => {
  await page.goto("/faculty");
  await expect(page).toHaveURL(/\/about#faculty$/);
});

test("results are not public yet", async ({ page }) => {
  const res = await page.goto("/results");
  expect(res?.status()).toBe(404);
});
