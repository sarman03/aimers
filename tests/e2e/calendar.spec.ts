import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts, and one course of its own (seedCalendar in scripts/e2e-server.ts).
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));

const SHOTS = process.env.CALENDAR_SHOTS; // a folder to save pictures in, when checking the design
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

async function login(browser: Browser, email: string, next: string, options = {}): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  return page;
}
const item = (page: Page, name: RegExp | string) => page.locator("[data-calendar-item]:visible").filter({ hasText: name });
/** Clicks the free half hour at this time (the grid starts at 8:00, 60px an hour). */
const clickSlot = (page: Page, column: number, hour: number) => page.locator("[data-slots]").nth(column).click({ position: { x: 30, y: (hour - 8) * 60 + 10 } });

test("a teacher asks for a class from a free slot, and changes only their own", async ({ browser }) => {
  const page = await login(browser, "calendar-teacher@example.com", "/teacher/calendar");
  await expect(page.getByRole("link", { name: "Week", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(item(page, "Motion basics")).toBeVisible();
  await expect(item(page, "Motion weekly test")).toBeVisible();

  await item(page, "Motion basics").click();
  const panel = page.getByRole("dialog", { name: "Motion basics" });
  await expect(panel.getByText("Kiran Calendar")).toBeVisible();
  await expect(panel.getByText("Reschedule")).toHaveCount(0); // the admin made this one
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  await clickSlot(page, 3, 14); // Thursday, 2 pm
  await expect(page.getByRole("heading", { level: 1, name: "Schedule a class" })).toBeVisible();
  await expect(page.getByLabel("Starts at")).toHaveValue(/T14:00$/);
  await page.getByLabel("Class title").fill("Forces doubt session");
  await page.getByRole("checkbox", { name: "Calendar Course: Calendar Batch" }).check();
  await page.getByRole("combobox", { name: "Subject" }).selectOption({ label: "Physics" });
  await page.getByLabel("Meeting link").fill("https://meet.google.com/abc-defg-hij");
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Forces doubt session" })).toBeVisible();

  await page.goto("/teacher/calendar");
  await page.getByRole("link", { name: "Next week" }).click();
  await item(page, "Forces doubt session").click();
  await expect(page.getByRole("dialog").getByText("Withdraw request").first()).toBeVisible();
  await page.context().close();
});

test("an admin filters by teacher, approves, reschedules and schedules from the calendar", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await login(browser, "calendar-admin@example.com", "/admin/calendar");
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(item(page, "Motion basics")).toBeVisible();
  // Two filters in a row, without waiting: both count.
  await page.getByRole("combobox", { name: "Teacher", exact: true }).selectOption({ label: "Kiran Calendar" });
  await page.getByRole("combobox", { name: "Subject" }).selectOption({ label: "Physics" });
  await expect(page).toHaveURL(/teacher=[a-f0-9]{24}.*subject=[a-f0-9]{24}/);
  await page.getByRole("combobox", { name: "Subject" }).selectOption("");
  await expect(page).not.toHaveURL(/subject=/);
  await expect(item(page, "Motion basics")).toBeVisible();
  await expect(item(page, "Motion weekly test")).toBeVisible(); // made by Kiran's login
  await shot(page, "admin-week");

  await item(page, "Forces doubt session").click();
  const panel = page.getByRole("dialog", { name: "Forces doubt session" });
  await expect(panel.getByRole("button", { name: "Approve class" })).toBeVisible();
  await shot(page, "admin-panel");
  await panel.getByRole("button", { name: "Approve class" }).click();
  await expect(page.getByText(/^Approved\./)).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/calendar\?.*teacher=/); // still the same filtered calendar

  await item(page, "Forces doubt session").click();
  await panel.getByText("Reschedule", { exact: true }).click();
  const time = panel.getByLabel("New start time");
  await time.fill((await time.inputValue()).replace("T14:00", "T10:30"));
  await panel.getByRole("button", { name: "Reschedule and tell students" }).click();
  await expect(page.getByText(/^Rescheduled\./)).toBeVisible();
  await expect(item(page, "Forces doubt session")).toContainText("10:30");

  // A clash is refused in the panel, which stays open.
  await item(page, "Forces doubt session").click();
  await panel.getByText("Reschedule", { exact: true }).click();
  const wednesday = new Date(`${(await time.inputValue()).slice(0, 10)}T00:00:00Z`);
  wednesday.setUTCDate(wednesday.getUTCDate() - 1);
  await time.fill(`${wednesday.toISOString().slice(0, 10)}T10:30`);
  await panel.getByRole("button", { name: "Reschedule and tell students" }).click();
  await expect(panel.getByRole("alert")).toContainText("already has");
  await panel.getByRole("button", { name: "Close" }).click();

  // Day: one column per teacher; a free slot carries the teacher and the time.
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/teacher=/);
  await page.getByRole("link", { name: "Day", exact: true }).click();
  await expect(page.locator("[data-column=none]")).toBeVisible();
  await shot(page, "admin-day");
  await page.getByRole("combobox", { name: "Teacher", exact: true }).selectOption({ label: "Kiran Calendar" });
  await expect(page.locator("[data-slots]")).toHaveCount(1);
  await clickSlot(page, 0, 16);
  await expect(page.getByRole("heading", { level: 1, name: "Schedule class" })).toBeVisible();
  await expect(page.getByLabel("Starts at")).toHaveValue(/T16:00$/);
  await expect(page.getByRole("combobox", { name: "Teacher (optional)" })).toHaveValue(/^[a-f0-9]{24}$/);

  await page.goto("/admin/calendar?view=month");
  await expect(page.getByRole("link", { name: "Month", exact: true })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => window.scrollTo(0, 700));
  await shot(page, "admin-month");
  await page.context().close();
});

test("a student sees and opens their classes and tests, on a computer and a phone", async ({ browser }) => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  const phone = { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };
  const page = await login(browser, "calendar-student@example.com", "/student/calendar", phone);
  await expect(page.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page"); // phones open on Day
  await expect(page.getByRole("combobox", { name: "Teacher", exact: true })).toHaveCount(0);
  await expect(page.locator("[data-slots]")).toHaveCount(0);
  await shot(page, "phone-day");
  await page.getByRole("link", { name: "Week", exact: true }).click();
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(item(page, "Forces doubt session")).toBeVisible();
  expect(await page.content()).not.toContain("meet.google.com");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, "phone-week");
  await item(page, "Motion basics").click();
  const panel = page.getByRole("dialog", { name: "Motion basics" });
  await expect(panel.getByText(/Join opens/)).toBeVisible();
  await expect(panel.getByText("Cancel class")).toHaveCount(0);
  await shot(page, "phone-panel");
  await panel.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Month", exact: true }).click();
  await expect(page.getByRole("link", { name: "Month", exact: true })).toHaveAttribute("aria-current", "page");
  await page.locator("main").evaluate(() => window.scrollTo(0, 350));
  await shot(page, "phone-month");

  await page.goto("/student/calendar?view=day&item=class:000000000000000000000000");
  await expect(page.getByRole("dialog", { name: "Not found" })).toContainText("no longer available");
  await page.context().close();
});

test("each calendar is only for its own role", async ({ browser }) => {
  const page = await login(browser, "calendar-teacher@example.com", "/teacher/calendar");
  await page.goto("/admin/calendar");
  await expect(page).toHaveURL(/\/teacher$/);
  await page.context().close();
});
