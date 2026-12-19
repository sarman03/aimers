import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode, latestEmail } from "./helpers/outbox";

// Students enrol through WhatsApp and an admin records the payment. Desktop only, because each test uses one
// shared account that can only be enrolled once. Role queries use exact names and wait for each page's h1,
// because Next keeps hidden copies of visited pages in the DOM.

const BUYER = "buyer@example.com";
const ADMIN = "payments-admin@example.com";
const ENROL_ADMIN = "enrol-admin@example.com"; // its own account: login codes can be requested once a minute
const COURSE = "ppmet-complete-course-2027";

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  const since = new Date(Date.now() - 1000);
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  return page;
}

/** Stands in for WhatsApp so the test never leaves the machine; resolves with the drafted message. */
async function catchWhatsApp(page: Page): Promise<() => Promise<string>> {
  await page.route(/^https:\/\/wa\.me\//, (r) => r.fulfill({ contentType: "text/html", body: "<h1>WhatsApp</h1>" }));
  return async () => {
    await page.waitForURL(/^https:\/\/wa\.me\/919876543210\?text=/);
    return new URL(page.url()).searchParams.get("text")!;
  };
}

test("a student enrols through WhatsApp and an admin unlocks all courses from the request", async ({ browser }) => {
  const student = await browser.newPage();
  const message = await catchWhatsApp(student);
  await student.goto(`/courses/${COURSE}`);
  await student.getByRole("link", { name: "Enrol on WhatsApp" }).click();
  const since = new Date(Date.now() - 1000);
  await student.getByLabel("Email address").fill(BUYER);
  await student.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await student.getByRole("button", { name: "Continue", exact: true }).click();
  await student.getByLabel("6-digit code").fill(await latestCode(student.request, BUYER, since));
  await student.getByRole("button", { name: "Verify and continue" }).click();
  const text = await message();
  expect(text).toContain("I want to enrol in PPMET & Nursing Course 2027 (Fateh Batch 2027)");
  expect(text).toContain("Name: Bhavna Buyer");
  expect(text).toContain(`Email: ${BUYER}`);

  const admin = await login(browser, ENROL_ADMIN, "/admin/enrolments");
  await expect(admin.getByRole("heading", { level: 1, name: "Enrolment requests" })).toBeVisible();
  const row = admin.getByRole("listitem").filter({ hasText: "Bhavna Buyer" });
  await expect(row.getByText("PPMET & Nursing Course 2027")).toBeVisible();
  await row.getByRole("link", { name: "Activate access" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Record offline payment" })).toBeVisible();
  await expect(admin.getByLabel("Student email")).toHaveValue(BUYER);
  await expect(admin.getByRole("checkbox", { name: /PPMET & Nursing Course 2027/ })).toBeChecked();
  await expect(admin.getByRole("checkbox", { name: /PAU CET & BSET Course 2027/ })).not.toBeChecked();
  await admin.getByRole("button", { name: "All courses" }).click();
  await expect(admin.getByRole("checkbox", { name: /PAU CET & BSET Course 2027/ })).toBeChecked();
  await admin.getByLabel("Amount received (₹)").fill("5000");
  const paid = new Date(Date.now() - 1000);
  await admin.getByRole("button", { name: "Record payment" }).click();
  await expect(admin.getByText("Payment recorded and access activated.")).toBeVisible();
  expect((await latestEmail(admin.request, BUYER, paid)).subject).toMatch(/^You're enrolled: .*PAU CET & BSET Course 2027/);
  await admin.goto("/admin/enrolments?status=activated");
  await expect(admin.getByRole("listitem").filter({ hasText: "Bhavna Buyer" })).toBeVisible();
  await admin.close();

  await student.goto("/student/courses");
  await expect(student.getByText("PAU CET & BSET Course 2027").first()).toBeVisible();
  await expect(student.getByText("PPMET & Nursing Course 2027").first()).toBeVisible();
  await student.goto(`/student/checkout/${COURSE}`); // the old checkout address leads to the enrol page
  await expect(student).toHaveURL(new RegExp(`/student/enrol/${COURSE}$`));
  await expect(student.getByText("You’re already enrolled in this course.")).toBeVisible();

  await student.goto("/student/payments");
  await expect(student.getByRole("heading", { level: 1, name: "Payments", exact: true })).toBeVisible();
  await student.getByRole("link", { name: /receipt for/ }).first().click();
  await expect(student.getByRole("heading", { level: 1, name: "Payment receipt" })).toBeVisible();
  await expect(student.getByText(/^AIM-\d{4}-\d{5}$/)).toBeVisible();
  await student.close();
});

test("an admin records an offline payment for a new student and manages the enrolment", async ({ browser }) => {
  const page = await login(browser, ADMIN, "/admin/payments/new");
  await expect(page.getByRole("heading", { level: 1, name: "Record offline payment" })).toBeVisible();
  const stamp = Date.now().toString(36);
  const email = `offline.${stamp}@example.com`;
  await page.getByLabel("Student email").fill(email);
  await page.getByLabel("Student name (new students only)").fill(`Offline ${stamp}`);
  await page.getByRole("checkbox", { name: /PAU CET & BSET Course 2027/ }).check();
  await page.getByLabel("Amount received (₹)").fill("6000");
  await page.getByLabel("Paid by").selectOption("bank_transfer");
  await page.getByLabel("Reference (optional)").fill(`UTR-${stamp}`);
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page).toHaveURL(/\/admin\/students\/[a-f0-9]{24}\?done=recorded$/);
  await expect(page.getByRole("heading", { level: 1, name: `Offline ${stamp}` })).toBeVisible();
  await expect(page.getByText("Payment recorded and access activated.")).toBeVisible();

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

test("enrol and payment admin pages require the right role", async ({ page }) => {
  await page.goto(`/student/enrol/${COURSE}`);
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent%2Fenrol/);
  expect((await page.request.get("/admin/payments/export")).status()).toBe(403);
});
