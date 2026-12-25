import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";
import { latestEmail } from "./helpers/outbox";

// Desktop only, because the seeded accounts are shared; phone width is checked by resizing. "Falak Student" is seeded
// with an instalment 10 days late, so their access is paused (scripts/e2e-server.ts).

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  return page;
}

/** Nothing may scroll sideways on a phone. With SHOTS=<folder>, also saves pictures of the page at both widths. */
async function fits(page: Page, name: string) {
  const shot = async (kind: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${kind}.png`, fullPage: true }); };
  await shot("desktop");
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} on a phone`).toBeLessThanOrEqual(390);
  await shot("phone");
  await page.setViewportSize(size);
}

const inDays = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + n * 86_400_000));

test("an admin starts instalments with a new student, then records the next one", async ({ browser }) => {
  const page = await login(browser, "fees-admin@example.com", "/admin/payments/new");
  await expect(page.getByRole("heading", { level: 1, name: "Record offline payment" })).toBeVisible();
  const stamp = Date.now().toString(36);
  const email = `parts.${stamp}@example.com`;
  await page.getByLabel("Student email").fill(email);
  await page.getByLabel("Student name (new students only)").fill(`Parts ${stamp}`);
  await page.getByRole("checkbox", { name: /PAU CET & BSET Course 2027/ }).check();
  await page.getByLabel("Amount received (₹)").fill("4000");
  await page.getByLabel("Paid by").selectOption("upi_offline");
  await page.getByRole("checkbox", { name: "Paying in instalments" }).check();
  await page.getByLabel("Total fee in instalments (₹)").fill("11000");
  await page.getByRole("button", { name: "Add an instalment" }).click();
  const part = (n: number) => page.getByRole("group", { name: `Remaining instalment ${n}`, exact: true });
  await part(1).getByLabel("Due date").fill(inDays(30));
  await part(2).getByLabel("Due date").fill(inDays(60));
  await part(1).getByLabel("Amount (₹)").fill("3000");
  await expect(page.getByText("₹4,000 is missing.")).toBeVisible();
  await part(2).getByLabel("Amount (₹)").fill("3000");
  // The server refuses a schedule that doesn't add up, and keeps what was typed.
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The payments add up to ₹10,000, but the total fee is ₹11,000" })).toBeVisible();
  await page.getByRole("button", { name: "Split the rest equally" }).click();
  await expect(part(2).getByLabel("Amount (₹)")).toHaveValue("3500");
  await expect(page.getByText("This matches the total.")).toBeVisible();
  await fits(page, "admin-start-instalments");
  const paid = new Date(Date.now() - 1000);
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.getByRole("heading", { level: 1, name: `Parts ${stamp}` })).toBeVisible();
  await expect(page.getByText(/until 12 May 2099 \(exam date\)/)).toBeVisible();
  const plan = page.getByRole("article", { name: /^Instalments for/ });
  await expect(plan.getByText("On track")).toBeVisible();
  await expect(plan.getByText("₹7,000", { exact: true })).toBeVisible();
  expect((await latestEmail(page.request, email, paid)).text).toContain("Still to pay: ₹7,000");

  await plan.getByText("Record an instalment").click();
  await expect(plan.getByLabel("Amount received (₹)")).toHaveValue("3500");
  await fits(page, "admin-student-plan");
  await plan.getByRole("button", { name: "Record instalment" }).click();
  await expect(page.getByText("Instalment recorded. ₹3,500 still to pay.")).toBeVisible();
  await expect(plan.getByText("₹7,500", { exact: true })).toBeVisible();
  await plan.getByRole("button", { name: "Record instalment" }).click();
  await expect(page.getByText("Instalment recorded. The fee is fully paid.")).toBeVisible();
  await expect(plan.getByText("Fully paid")).toBeVisible();
  await expect(plan.getByText("Record an instalment")).toBeHidden();
  await page.close();
});

test("a late student is paused, and access opens again when the instalment is recorded", async ({ browser }) => {
  const student = await login(browser, "fees-student@example.com", "/student");
  const notice = student.getByRole("list", { name: "Instalments" });
  await expect(notice.getByText(/Your access is paused because your instalment of ₹3,000 was due/)).toBeVisible();
  const pay = notice.getByRole("link", { name: "Pay on WhatsApp" });
  expect(decodeURIComponent((await pay.getAttribute("href"))!)).toContain("I want to pay my instalment of ₹3,000 for University Entrance Foundation Course 2027");
  await fits(student, "student-home-paused");
  await student.goto("/student/payments");
  await expect(student.getByRole("article", { name: /^Instalments for/ }).getByText("Late, access paused")).toBeVisible();
  await fits(student, "student-payments");
  await student.goto("/student/courses");
  await student.getByRole("link", { name: "University Entrance Foundation Course 2027" }).click();
  await expect(student.getByText("Your results and progress are safe.")).toBeVisible();
  await expect(student.getByRole("link", { name: /Live classes/ }).and(student.locator("main a"))).toHaveCount(0);

  const admin = await login(browser, "fees-admin@example.com", "/admin/payments/due");
  const row = admin.getByRole("row", { name: /Falak Student/ });
  await expect(row.getByText("Late, access paused")).toBeVisible();
  await fits(admin, "admin-fees-due");
  await row.getByRole("link", { name: "Falak Student" }).click();
  await expect(admin.getByText(/Paused because an instalment is late/)).toBeVisible();
  const plan = admin.getByRole("article", { name: /^Instalments for/ });
  await plan.getByText("Record an instalment").click();
  await plan.getByRole("button", { name: "Record instalment" }).click();
  await expect(admin.getByText("Instalment recorded. ₹4,000 still to pay.")).toBeVisible();
  await expect(admin.getByText(/Paused because an instalment is late/)).toHaveCount(0);
  await plan.getByText("Change amounts or due dates").click();
  await plan.getByLabel("Due date").fill(inDays(45));
  await plan.getByRole("button", { name: "Save schedule" }).click();
  await expect(admin.getByText("Schedule saved.")).toBeVisible();
  await admin.close();

  await student.reload();
  await expect(student.getByText("Your results and progress are safe.")).toHaveCount(0);
  await expect(student.locator("main").getByRole("link", { name: /Live classes/ })).toBeVisible();
  await student.goto("/student/payments");
  await student.getByRole("link", { name: /receipt for/ }).first().click();
  await expect(student.getByRole("heading", { level: 1, name: "Payment receipt" })).toBeVisible();
  await expect(student.getByRole("article", { name: "Payment receipt" }).getByText("Still to pay")).toBeVisible();
  await fits(student, "student-receipt");
  await student.close();
});

test("a course batch shows its exam date to admins, and the website says access lasts until the exam", async ({ browser }) => {
  const admin = await login(browser, "fees-admin@example.com", "/admin/courses");
  await admin.getByRole("link", { name: /PAU CET & BSET Course 2027/ }).first().click();
  await admin.getByText("Fateh Batch 2027").first().click();
  await expect(admin.getByLabel("Exam date").first()).toHaveValue("2099-05-12");
  await fits(admin, "admin-exam-date");
  await admin.goto("/courses/pau-cet-complete-course-2027");
  await expect(admin.getByText("Access until your exam.")).toBeVisible();
  await fits(admin, "website-course");
  await admin.close();
});
