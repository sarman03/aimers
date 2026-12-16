import { expect, test } from "@playwright/test";

test("header navigation reaches every main section", async ({ page, isMobile }) => {
  await page.goto("/login");
  if (isMobile) await page.getByRole("button", { name: /open menu/i }).click();
  const nav = page.getByRole("navigation", { name: /main/i });
  for (const label of ["Home", "About Us", "Courses", "Test Series", "Study Material", "Faculty", "Results", "Contact Us"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /student login/i }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /register now/i }).first()).toBeVisible();
});

test("WhatsApp button offers four enquiry purposes with wa.me links", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /chat on whatsapp/i }).click();
  const menu = page.getByRole("menu", { name: /whatsapp/i });
  for (const label of ["New admission", "Course enquiry", "Existing student support", "General enquiry"]) {
    const link = menu.getByRole("menuitem", { name: label });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);
  }
});

test("footer shows legal links", async ({ page }) => {
  await page.goto("/login");
  const footer = page.getByRole("contentinfo");
  for (const label of ["Privacy Policy", "Terms & Conditions", "Refund Policy"]) {
    await expect(footer.getByRole("link", { name: label })).toBeVisible();
  }
});
