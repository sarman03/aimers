import { expect, test } from "@playwright/test";

test("homepage shows the main sections and links to courses", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Explore Courses" }).first()).toBeVisible();
  for (const heading of ["Courses & examinations", "Featured courses", "Why choose Aimers?", "About Aimers", "Admission enquiry"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /PAU CET Complete Course 2027/ })).toBeVisible();
  // Results are admin-only for now: the homepage has no results section
  await expect(page.getByRole("heading", { name: /results/i })).toHaveCount(0);
});
