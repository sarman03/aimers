import { expect, test } from "@playwright/test";

test("homepage shows the main sections and links to courses", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Explore Courses" }).first()).toBeVisible();
  for (const heading of ["Courses & examinations", "Featured courses", "Why choose Aimers?", "About Aimers", "Admission enquiry"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /PAU CET & BSET Course 2027/ })).toBeVisible();
  // Exams without courses are hidden.
  await expect(page.getByRole("link", { name: /PPMET & Nursing/ }).first()).toBeVisible();
  await expect(page.locator('a[href="/exams/university-entrance"], a[href="/exams/agriculture-exams"]')).toHaveCount(0);
  // Results are admin-only for now: the homepage has no results section
  await expect(page.getByRole("heading", { name: /results/i })).toHaveCount(0);
});
