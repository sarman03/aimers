import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts and one course of its own (seedRepeats in scripts/e2e-server.ts). Role queries,
// because Next keeps hidden copies of visited pages in the DOM.
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));

const SHOTS = process.env.REPEAT_SHOTS; // a folder to save pictures in, when checking the design
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/r-${name}.png`, fullPage: true }); } };

/** The Monday two weeks from now, in India, plus some days: "YYYY-MM-DD". */
const day = (n: number) => {
  const d = new Date(Date.now() + 330 * 60_000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 14 + n);
  return d.toISOString().slice(0, 10);
};

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}
const item = (page: Page, text: string) => page.locator("[data-calendar-item]:visible").filter({ hasText: text });

async function fill(page: Page, title: string, time: string, days: string[], until: string) {
  await page.getByRole("textbox", { name: "Class title" }).fill(title);
  await page.getByRole("checkbox", { name: "Repeat Course: Repeat Batch" }).check();
  await page.getByRole("combobox", { name: "Subject" }).selectOption({ label: "Physics" });
  await page.getByRole("textbox", { name: "Meeting link" }).fill("https://meet.google.com/rep-eatt-tst");
  await page.getByLabel("Starts at").fill(`${day(0)}T${time}`);
  await page.getByRole("checkbox", { name: "Repeat every week" }).check();
  await expect(page.getByRole("checkbox", { name: "Monday" })).toBeChecked(); // the first class's own day
  for (const d of days) await page.getByRole("checkbox", { name: d }).check({ force: true });
  await page.getByLabel("Last date").fill(until);
}

test("a teacher asks for a set, and the admin approves it in one go", async ({ browser }) => {
  const teacher = await login(browser, "repeat-teacher@example.com", "/teacher/classes/new");
  await expect(teacher.getByRole("heading", { level: 1, name: "Schedule a class" })).toBeVisible();
  await fill(teacher, "Optics", "09:00", ["Wednesday"], day(9));
  await expect(teacher.getByText(/^Every Monday and Wednesday, 9:00 am, .*\(4 classes\)$/)).toBeVisible();
  await teacher.getByRole("button", { name: "Send for approval" }).click();
  await expect(teacher.getByText("4 classes sent to the admin for approval.")).toBeVisible();
  await expect(teacher.getByText(/Repeats: Every Monday and Wednesday/)).toBeVisible();
  const url = new URL(teacher.url()).pathname.replace("/teacher", "/admin");
  await teacher.close();

  const admin = await login(browser, "repeat-admin@example.com", url);
  await expect(admin.getByRole("heading", { level: 1, name: "Optics" })).toBeVisible();
  await admin.getByRole("button", { name: "Approve the whole set" }).click();
  await expect(admin.getByText(/^Approved\./)).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Waiting for your approval" })).toHaveCount(0);
  await admin.close();
});

test("an admin schedules around a clash, then moves and cancels the later classes from the calendar", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await login(browser, "repeat-admin@example.com", "/admin/classes/new");
  await expect(page.getByRole("heading", { level: 1, name: "Schedule class" })).toBeVisible();
  await fill(page, "Waves", "09:30", ["Tuesday"], day(8)); // both Mondays overlap Optics
  await page.getByRole("button", { name: "Schedule class" }).click();
  await expect(page.getByText("2 of the 4 dates clash with another class. Nothing is scheduled yet.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: 'already has "Optics"' })).toHaveCount(2);
  await shot(page, "clash");
  await page.getByRole("checkbox", { name: "Leave out these dates" }).check();
  await page.getByRole("button", { name: "Schedule class" }).click();
  await expect(page.getByText("2 classes scheduled. 2 clashing dates were left out.")).toBeVisible();
  await shot(page, "class");

  // From the calendar: this and the later one move to 6 pm.
  await page.goto(`/admin/calendar?view=week&date=${day(1)}`);
  await item(page, "Waves").click();
  const panel = page.getByRole("dialog", { name: "Waves" });
  await expect(panel.getByText(/^Every Tuesday, 9:30 am/)).toBeVisible();
  await panel.getByText("Reschedule", { exact: true }).click();
  await panel.getByLabel("New start time").fill(`${day(1)}T18:00`);
  await panel.getByRole("radio", { name: "This and the 1 later class" }).first().check();
  await shot(page, "panel");
  await panel.getByRole("button", { name: "Reschedule and tell students" }).click();
  await expect(page.getByText(/^Classes rescheduled\./)).toBeVisible();
  await expect(item(page, "Waves")).toContainText("6:00 pm");
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${day(8)}`));
  await expect(item(page, "Waves")).toContainText("6:00 pm");

  // Only this one is cancelled; the earlier class stays.
  await item(page, "Waves").click();
  await expect(panel.getByRole("radio")).toHaveCount(0); // no later class, so nothing to ask
  await panel.getByText("Cancel class", { exact: true }).first().click();
  await panel.getByRole("button", { name: "Cancel class" }).click();
  await page.getByRole("dialog", { name: 'Cancel "Waves"?' }).getByRole("button", { name: "Cancel class" }).click();
  await expect(page.getByText(/^Class cancelled\./)).toBeVisible();
  await page.close();
});

test("cancelling a whole set says how many classes it is", async ({ browser }) => {
  const page = await login(browser, "repeat-admin@example.com", `/admin/calendar?view=week&date=${day(0)}`);
  await item(page, "Optics").first().click();
  const panel = page.getByRole("dialog", { name: "Optics" });
  await panel.getByText("Cancel class", { exact: true }).first().click();
  await panel.locator("form", { has: page.getByRole("button", { name: "Cancel class" }) }).getByRole("radio", { name: "This and all 3 later classes" }).check();
  await panel.getByRole("button", { name: "Cancel class" }).click();
  const ask = page.getByRole("dialog", { name: 'Cancel 4 classes of "Optics"?' });
  await ask.getByRole("button", { name: "Cancel 4 classes" }).click();
  await expect(page.getByText(/^Classes cancelled\./)).toBeVisible();
  await expect(item(page, "Optics")).toHaveCount(2);
  await expect(item(page, "Optics").first()).toContainText("Cancelled");
  await page.close();
});
