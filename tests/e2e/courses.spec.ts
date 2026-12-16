import { expect, test } from "@playwright/test";

test("course detail shows price, validity, open batch, syllabus and a Buy Now that goes to login", async ({ page }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  await expect(page.getByText("₹9,999").first()).toBeVisible();
  await expect(page.getByText("₹14,999").first()).toBeVisible();
  await expect(page.getByText("1 year access").first()).toBeVisible();
  await expect(page.getByText("PAU CET 2027 — Batch A")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Syllabus" })).toBeVisible();
  const buy = page.getByRole("link", { name: "Buy Now" });
  await expect(buy).toHaveAttribute("href", "/login?next=/courses/pau-cet-complete-course-2027");
});

test("exam category page lists only its courses", async ({ page }) => {
  await page.goto("/exams/ppmet");
  await expect(page.getByRole("link", { name: /PPMET Complete Course 2027/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /PAU CET Complete Course 2027/ })).toHaveCount(0);
});

test("unknown course and category return 404", async ({ page }) => {
  expect((await page.goto("/courses/does-not-exist"))?.status()).toBe(404);
  expect((await page.goto("/exams/does-not-exist"))?.status()).toBe(404);
});
