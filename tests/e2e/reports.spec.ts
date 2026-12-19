import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode } from "./helpers/outbox";

// Desktop only: shared seeded accounts. scripts/e2e-server.ts seeds the PAU CET batch with "Reports seed test":
// Rhea Student scored 3/4 (75%), Rohan Student 0/4 (0%). Ritu Teacher is assigned to that batch.

test.describe.configure({ mode: "serial" });

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  const since = new Date(Date.now() - 1000);
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: shared accounts");
});

test("teacher sees the batch report, who needs attention, and can export it", async ({ browser }) => {
  const page = await login(browser, "reports-teacher@example.com", "/teacher");
  await expect(page.getByRole("heading", { name: "Latest results" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Reports seed test" }).getByText("2 students · average 37.5%")).toBeVisible();

  await page.getByRole("link", { name: "Batch report" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /PAU CET & BSET Course 2027/ })).toBeVisible();
  const attention = page.getByRole("table", { name: "Students who need attention" });
  await expect(attention.getByRole("row").filter({ hasText: "Rohan Student" })).toContainText("0%");
  await expect(attention).not.toContainText("Rhea Student");

  const tests = page.getByRole("table", { name: "Tests" });
  const row = tests.getByRole("row").filter({ hasText: "Reports seed test" });
  await expect(row).toContainText(/2 of \d+/); // payments.spec.ts may enrol more students in this batch meanwhile
  await expect(row).toContainText("37.5%");
  await expect(row).toContainText("75%");
  await expect(page.getByRole("img", { name: /Score distribution for Reports seed test: 2 students/ })).toBeVisible();
  await expect(page.getByRole("table", { name: "Subject" }).getByRole("row").filter({ hasText: "Biology" })).toContainText("60%"); // 3 right of 5 answered

  // Raising the bar to 80% flags Rhea too.
  await page.getByLabel("Average below (%)").fill("80");
  await page.getByRole("button", { name: "Update" }).click();
  await expect(page.getByRole("table", { name: "Students who need attention" }).getByRole("row").filter({ hasText: "Rhea Student" })).toContainText("75%");

  const href = (await page.getByRole("link", { name: "Download CSV" }).getAttribute("href"))!;
  const res = await page.request.get(href);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  expect(csv).toContain('"Reports seed test (%)"');
  expect(csv).toContain('"Rhea Student","reports-student@example.com","Active","75","75"');

  // Not their batch: no report. (Signed-in pages stream, so the not-found page arrives with a 200.)
  await page.goto("/teacher/reports/000000000000000000000000");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/page not found/i);
  await page.close();
});

test("student sees their performance", async ({ browser }) => {
  const page = await login(browser, "reports-student@example.com", "/student/performance");
  await expect(page.getByRole("heading", { level: 1, name: "Performance" })).toBeVisible();
  await expect(page.getByText("Tests taken").locator("..")).toContainText("1");
  await expect(page.getByText("Average score").locator("..")).toContainText("75%");
  await expect(page.getByRole("img", { name: /Score over time: 1 attempts/ })).toBeVisible();
  await expect(page.getByRole("table", { name: "Subject" }).getByRole("row").filter({ hasText: "Biology" })).toContainText("75%");
  await page.getByRole("table", { name: "Your results" }).getByRole("link", { name: "Reports seed test" }).click();
  await expect(page.getByRole("heading", { name: "Your score" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/student/performance");
  await expect(page.getByRole("heading", { level: 1, name: "Performance" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.close();
});
