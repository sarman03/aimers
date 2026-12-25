import { expect, test, type Browser, type Page } from "@playwright/test";
import { confirmDialog } from "./helpers/confirm";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: a shared admin account. Phone width is checked by resizing. The course is shared with other specs, so
// this one looks only for its own classes, at an hour nobody else uses.
test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));

const COURSE = "/courses/pau-cet-complete-course-2027";

/** The Monday nine weeks from now, in India, plus some days: "YYYY-MM-DD". */
const day = (n: number) => {
  const d = new Date(Date.now() + 330 * 60_000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 63 + n);
  return d.toISOString().slice(0, 10);
};

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  return page;
}

async function fits(page: Page, name: string) {
  const shot = async (kind: string) => { if (process.env.SHOTS) await page.locator("section", { has: page.getByRole("heading", { name: "Class schedule" }) }).screenshot({ path: `${process.env.SHOTS}/${name}-${kind}.png` }); };
  await shot("desktop");
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot("phone");
  await page.setViewportSize(size);
}

test("classes appear on the course page by week, month and in full, and follow changes", async ({ browser }) => {
  test.setTimeout(120_000);
  const title = `Optics ${Date.now().toString(36)}`;
  const admin = await login(browser, "fees-admin@example.com", "/admin/classes/new");
  await expect(admin.getByRole("heading", { level: 1, name: "Schedule class" })).toBeVisible();
  await admin.getByRole("textbox", { name: "Class title" }).fill(title);
  await admin.getByRole("checkbox", { name: /PAU CET & BSET Course 2027.*Fateh Batch/ }).check();
  await admin.getByRole("combobox", { name: "Subject" }).selectOption({ label: "Physics" });
  await admin.getByRole("textbox", { name: "Meeting link" }).fill("https://meet.google.com/sch-edul-tst");
  await admin.getByLabel("Starts at").fill(`${day(0)}T06:10`);
  await admin.getByRole("checkbox", { name: "Repeat every week" }).check();
  await admin.getByRole("checkbox", { name: "Wednesday" }).check({ force: true });
  await admin.getByLabel("Last date").fill(day(9));
  await admin.getByRole("button", { name: "Schedule class" }).click();
  await expect(admin.getByText("4 classes scheduled.")).toBeVisible();
  const classUrl = new URL(admin.url()).pathname;

  const visitor = await browser.newPage();
  await visitor.goto(COURSE);
  const section = visitor.locator("section", { has: visitor.getByRole("heading", { name: "Class schedule" }) });
  const mine = section.getByText(title, { exact: true });
  expect(await visitor.content()).not.toContain("meet.google.com");
  await expect(section.getByRole("button", { name: "Week", exact: true })).toHaveAttribute("aria-pressed", "true");
  const later = section.getByRole("button", { name: "Later week" });
  while ((await mine.count()) === 0) await later.click(); // jumps from one week with something to the next
  await expect(mine).toHaveCount(2);
  await expect(section.getByText("6:10 am").first()).toBeVisible();
  await fits(visitor, "schedule-week");
  await section.getByRole("button", { name: "Month", exact: true }).click();
  expect(await mine.count()).toBeGreaterThanOrEqual(2);
  await fits(visitor, "schedule-month");
  await section.getByRole("button", { name: "Full schedule" }).click();
  await expect(mine).toHaveCount(4);
  await fits(visitor, "schedule-full");

  await admin.goto(classUrl);
  await admin.getByRole("button", { name: /^Cancel class/ }).click();
  await confirmDialog(admin, "Cancel class");
  await expect(admin.getByText(/cancelled\. Students in/).first()).toBeVisible();
  await visitor.reload();
  await section.getByRole("button", { name: "Full schedule" }).click();
  await expect(mine).toHaveCount(3);

  await admin.goto("/admin/courses");
  await admin.getByRole("link", { name: /PAU CET & BSET Course 2027/ }).first().click();
  await admin.getByRole("button", { name: "Hide from website" }).click();
  await expect(admin.getByText("Not shown on the website", { exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Batches", exact: true })).toBeVisible();
  await expect(section).toHaveCount(0);
  await admin.getByRole("button", { name: "Show on website" }).click();
  await expect(admin.getByText("Shown on the website", { exact: true })).toBeVisible();
  await admin.close();
  await visitor.close();
});
