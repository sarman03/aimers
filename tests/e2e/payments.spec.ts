import { expect, test, type Browser, type Page } from "@playwright/test";
import { latestCode, latestEmail } from "./helpers/outbox";

// Payments run in test mode: the mock gateway approves every payment. Desktop only, because each test uses one
// shared account and a purchase can only happen once. Role queries use exact names and wait for each page's h1,
// because Next keeps hidden copies of visited pages in the DOM.

const BUYER = "buyer@example.com";
const ADMIN = "payments-admin@example.com";
const COURSE = "ppmet-complete-course-2027";

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  const since = new Date(Date.now() - 1000);
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  return page;
}

test("a student buys a course, sees it in My courses and opens the receipt", async ({ browser }) => {
  const page = await login(browser, BUYER, `/student/checkout/${COURSE}`);
  await expect(page.getByRole("heading", { level: 1, name: "Checkout", exact: true })).toBeVisible();
  await expect(page.getByText("Test mode: payments are simulated")).toBeVisible();
  const since = new Date(Date.now() - 1000);
  await page.getByRole("button", { name: /^Pay ₹/ }).click();

  await expect(page).toHaveURL(/\/student\/courses\/[a-f0-9]{24}\?done=paid$/);
  await expect(page.getByText("Payment successful. Your course is active.")).toBeVisible();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  expect((await latestEmail(page.request, BUYER, since)).subject).toMatch(/^You're enrolled: /);

  await page.goto(`/student/checkout/${COURSE}`);
  await expect(page.getByText("You’re already enrolled in this course.")).toBeVisible();

  await page.goto("/student/payments");
  await expect(page.getByRole("heading", { level: 1, name: "Payments", exact: true })).toBeVisible();
  await page.getByRole("link", { name: /receipt for/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Payment receipt" })).toBeVisible();
  await expect(page.getByText(/^AIM-\d{4}-\d{5}$/)).toBeVisible();
  await page.close();
});

test("an admin records an offline payment for a new student and manages the enrolment", async ({ browser }) => {
  const page = await login(browser, ADMIN, "/admin/payments/new");
  await expect(page.getByRole("heading", { level: 1, name: "Record offline payment" })).toBeVisible();
  const stamp = Date.now().toString(36);
  const email = `offline.${stamp}@example.com`;
  await page.getByLabel("Student email").fill(email);
  await page.getByLabel("Student name (new students only)").fill(`Offline ${stamp}`);
  await page.getByLabel("Course and batch").selectOption({ index: 1 });
  await page.getByLabel("Amount received (₹)").fill("6000");
  await page.getByLabel("Paid by").selectOption("bank_transfer");
  await page.getByLabel("Reference (optional)").fill(`UTR-${stamp}`);
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page).toHaveURL(/\/admin\/students\/[a-f0-9]{24}\?done=recorded$/);
  await expect(page.getByRole("heading", { level: 1, name: `Offline ${stamp}` })).toBeVisible();
  await expect(page.getByText("Payment recorded and the course activated.")).toBeVisible();

  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(page.getByText("Suspended", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reactivate", exact: true }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  await page.goto(`/admin/payments?q=${stamp}`);
  await expect(page.getByRole("heading", { level: 1, name: "Payments", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: new RegExp(email) })).toBeVisible();
  const csv = await page.request.get(`/admin/payments/export?q=${stamp}`);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain(`"UTR-${stamp}"`);
  await page.close();
});

test("checkout and payment admin pages require the right role", async ({ page }) => {
  await page.goto(`/student/checkout/${COURSE}`);
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent%2Fcheckout/);
  expect((await page.request.get("/admin/payments/export")).status()).toBe(403);
});
