import { expect, test } from "@playwright/test";

test("header navigation reaches every main section", async ({ page, isMobile }) => {
  await page.goto("/login");
  if (isMobile) await page.getByRole("button", { name: /open menu/i }).click();
  const nav = page.getByRole("navigation", { name: /main/i });
  for (const label of ["Home", "About Us", "Courses", "Test Series", "Study Material", "Free Resources", "Contact Us"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Login", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /register now/i }).first()).toBeVisible();
});

test("on phones the WhatsApp button hides while the menu is open, so Login and Register stay clear", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only: desktop has no slide-in menu");
  await page.goto("/about");
  const whatsapp = page.getByRole("button", { name: "Chat on WhatsApp" });
  await expect(whatsapp).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Register Now" })).toBeVisible();
  await expect(whatsapp).toBeHidden();
  await page.getByRole("button", { name: "Close menu" }).click();
  await expect(whatsapp).toBeVisible();
});

test("WhatsApp button offers four enquiry purposes with wa.me links", async ({ page }) => {
  await page.goto("/about");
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

test("the phone menu fills the screen after scrolling too", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only: desktop has no slide-in menu");
  await page.goto("/about");
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(page.getByRole("banner")).toHaveAttribute("data-surface", "light");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  expect((await menu.boundingBox())!.height).toBeGreaterThan(600);
  for (const label of ["Home", "About Us", "Courses", "Test Series", "Study Material", "Free Resources", "Contact Us", "Login", "Register Now"]) {
    await expect(menu.getByRole("link", { name: label, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await menu.getByRole("link", { name: "Courses", exact: true }).click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(menu).toBeHidden();
});

test("on phones the WhatsApp button leaves the forms and the footer links clear", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only: on desktop there is room beside the form");
  for (const path of ["/login", "/register"]) {
    await page.goto(path);
    await expect(page.locator(".whatsapp-fab")).toBeHidden();
  }
  for (const path of ["/about", "/courses/pau-cet-complete-course-2027"]) {
    await page.goto(path);
    const button = page.getByRole("button", { name: "Chat on WhatsApp" });
    await expect(button).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const link = page.getByRole("contentinfo").getByRole("link", { name: "Refund Policy" });
    await expect.poll(async () => {
      const [l, b] = [(await link.boundingBox())!, (await button.boundingBox())!];
      return l.y + l.height <= b.y;
    }).toBe(true);
  }
});

test("the footer email stays on one line", async ({ page }) => {
  await page.goto("/about");
  const email = page.getByRole("contentinfo").locator('a[href^="mailto:"]');
  for (const width of [360, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    // The live address, longer than the test one.
    const lines = await email.evaluate((a) => { a.textContent = "aimersbyarmaansood@gmail.com"; return a.getClientRects().length === 1 && a.getBoundingClientRect().height < 30; });
    expect(lines, `at ${width}px`).toBe(true);
  }
});

test("the policies are final, with no draft notice", async ({ page }) => {
  await page.goto("/refund-policy");
  await expect(page.getByRole("heading", { level: 2, name: "Full refund" })).toBeVisible();
  await expect(page.getByText(/draft policy/i)).toHaveCount(0);
  for (const [path, title] of [["/privacy", "Privacy Policy"], ["/terms", "Terms & Conditions"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText(/draft policy/i)).toHaveCount(0);
  }
});
