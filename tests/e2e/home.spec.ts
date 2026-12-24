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
});

// The headline is left out: admin-content.spec.ts edits it in the shared database.
test("the first screen names Fateh Batch, its dates and who it is for, with both ways to act", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await expect(page).toHaveTitle(/Fateh Batch 2027.*PAU CET & BSET/);
  const hero = page.locator("main section").first();
  for (const text of ["Fateh Batch 2027", "Launch: 29 December 2026", "Classes start: 12 January 2027", /^For Class 12 students/]) {
    await expect(hero.getByText(text, typeof text === "string" ? { exact: true } : {})).toBeInViewport({ ratio: 1 });
  }
  const [line, button] = [(await hero.getByText(/^For Class 12 students/).boundingBox())!, (await page.locator(".whatsapp-fab button").boundingBox())!];
  expect(line.x + line.width <= button.x || line.y + line.height <= button.y).toBe(true); // not under the round button
  const whatsapp = hero.getByRole("link", { name: "Talk on WhatsApp" });
  await expect(whatsapp).toBeInViewport({ ratio: 1 });
  await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/919041514900\?text=.*Fateh%20Batch%202027/);
  await hero.getByRole("link", { name: "Join Fateh Batch" }).click();
  await expect(page).toHaveURL(/\/courses\/pau-cet-complete-course-2027$/);
});
