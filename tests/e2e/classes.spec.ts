import { expect, test, type Browser, type Page } from "@playwright/test";
import { confirmDialog } from "./helpers/confirm";
import { E2E_PASSWORD, firstLogin } from "./helpers/login";
import { latestEmail, runScheduler } from "./helpers/outbox";

// Desktop only: shared seeded accounts. class-student@example.com is enrolled (scripts/e2e-server.ts) in the
// University Entrance Foundation course's first batch. Role queries use exact names and wait for each page's h1,
// because Next keeps hidden copies of visited pages in the DOM.

test.describe.configure({ mode: "serial" });

const ADMIN = "classes-admin@example.com";
const STUDENT = "class-student@example.com";
const stamp = Date.now().toString(36);
const TEACHER = `teacher.${stamp}@example.com`;
const TITLE = `Soil science ${stamp}`;
const MEET = "https://meet.google.com/abc-defg-hij";
let admin: Page;
let student: Page;
let classUrl = "";

/** "YYYY-MM-DDTHH:mm" in India time, `ms` from now. */
const ist = (ms: number) => new Date(Date.now() + ms + 330 * 60_000).toISOString().slice(0, 16);

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

test.beforeAll(async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: shared accounts");
  admin = await login(browser, ADMIN, "/admin/teachers/new");
});
test.afterAll(async () => {
  await admin?.close();
  await student?.close();
});

test("admin creates a teacher and assigns a batch", async () => {
  await expect(admin.getByRole("heading", { level: 1, name: "New teacher", exact: true })).toBeVisible();
  await admin.getByLabel("Full name", { exact: true }).fill(`Tara ${stamp}`);
  await admin.getByLabel("Login email (optional)").fill(TEACHER);
  await admin.getByRole("button", { name: "Create teacher" }).click();
  await expect(admin).toHaveURL(/\/admin\/teachers\/[a-f0-9]{24}(\?done=teacher_created)?$/);
  await expect(admin.getByText("We've emailed them a temporary password to log in.")).toBeVisible();
  const batch = admin.getByLabel("Batch", { exact: true });
  const label = (await batch.locator("option", { hasText: "University Entrance" }).first().textContent())!.trim();
  await batch.selectOption({ label });
  await admin.getByRole("group", { name: "Subjects they teach in this batch" }).getByRole("checkbox").first().check();
  await admin.getByRole("button", { name: "Save assignment" }).click();
  await expect(admin.getByText("Batch assignment saved.")).toBeVisible();
});

test("admin schedules a class starting in 5 minutes", async () => {
  await admin.goto("/admin/classes/new");
  await expect(admin.getByRole("heading", { level: 1, name: "Schedule class", exact: true })).toBeVisible();
  await admin.getByLabel("Class title").fill(TITLE);
  await admin.getByRole("group", { name: "Batches" }).getByRole("checkbox", { name: /University Entrance/ }).first().check();
  await admin.getByLabel("Subject", { exact: true }).selectOption({ index: 1 });
  await admin.getByLabel("Meeting link").fill("https://zoom.us/j/1");
  await admin.getByLabel("Starts at").fill(ist(5 * 60_000));
  await admin.getByRole("button", { name: "Schedule class" }).click();
  await expect(admin.getByText(/A Google Meet link looks like/)).toBeVisible();
  await admin.getByLabel("Meeting link").fill(MEET);
  await admin.getByRole("button", { name: "Schedule class" }).click();
  // The seeded class in progress is in the same batch: the admin is warned and may keep both.
  await expect(admin.getByText(/already has "Plant cells live"/)).toBeVisible();
  await admin.getByText("Schedule anyway, even if it overlaps", { exact: false }).click();
  await admin.getByRole("button", { name: "Schedule class" }).click();
  await expect(admin).toHaveURL(/\/admin\/classes\/[a-f0-9]{24}(\?done=created)?$/);
  classUrl = new URL(admin.url()).pathname;
});

test("the enrolled student sees the class and Join opens Meet; the link is not in the page", async ({ browser }) => {
  student = await login(browser, STUDENT, "/student/classes");
  const page = student;
  await expect(page.getByRole("heading", { level: 1, name: "Live classes", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
  expect(await page.content()).not.toContain("meet.google.com");
  const join = page.getByRole("link", { name: new RegExp(`Join class.*${TITLE}`) });
  const href = (await join.getAttribute("href"))!;
  const res = await page.request.get(href, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toBe(MEET);
});

test("cancelling tells the student and closes the join link", async () => {
  await admin.goto(classUrl);
  await admin.getByLabel("Reason (optional, shown to students)").nth(1).fill("Public holiday");
  const since = new Date(Date.now() - 1000);
  await admin.getByRole("button", { name: "Cancel class" }).click();
  await confirmDialog(admin, "Cancel class");
  await expect(admin.getByText(/^Class cancelled\. Students in its batches/)).toBeVisible();
  await runScheduler(admin.request); // class-change emails are queued and leave on the next tick
  expect((await latestEmail(admin.request, STUDENT, since)).subject).toBe(`Class cancelled: ${TITLE}`);

  await student.goto("/student/announcements");
  await expect(student.getByRole("heading", { level: 1, name: "Announcements", exact: true })).toBeVisible();
  await expect(student.getByText(new RegExp(`Class cancelled: ${TITLE}`))).toBeVisible();
  const id = classUrl.split("/").pop();
  const res = await student.request.get(`/api/classes/${id}/join`, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toContain("/student/classes?notice=cancelled");
});

test("the assigned teacher sees the batch and the class, and takes attendance", async ({ browser }) => {
  test.setTimeout(90_000); // two sign-ins and several first-time page compiles
  const page = await browser.newPage();
  await firstLogin(page, TEACHER, "/teacher");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome, Tara", exact: true })).toBeVisible();
  await expect(page.getByText(/University Entrance/).first()).toBeVisible();
  await page.goto("/teacher/classes");
  await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();

  // Attendance for the seeded class in progress (scripts/e2e-server.ts): the student's Join click fills the sheet.
  await student.goto("/student/classes");
  await expect(student.getByRole("heading", { level: 1, name: "Live classes", exact: true })).toBeVisible();
  const join = student.getByRole("link", { name: /Join class.*Plant cells live/ });
  expect((await student.request.get((await join.getAttribute("href"))!, { maxRedirects: 0 })).status()).toBe(302);

  await page.getByRole("link", { name: /^Take attendance.*Plant cells live$/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Attendance", exact: true })).toBeVisible();
  await expect(page.getByText(/Not saved yet/)).toBeVisible();
  const row = page.getByRole("group", { name: "Charan Student" });
  await expect(row.getByRole("radio", { name: "Present" })).toBeChecked();
  await expect(page.getByText(/Clicked Join at/)).toBeVisible();
  await row.getByText("Late", { exact: true }).click();
  await expect(row.getByRole("radio", { name: "Late" })).toBeChecked();
  await page.getByRole("button", { name: "Save attendance" }).click();
  await expect(page.getByText(/^Attendance saved: \d+ present, \d+ late, \d+ absent\.$/)).toBeVisible();
  await expect(page.getByText(/^Saved .+ by Tara/)).toBeVisible();
  await page.close();

  await student.goto("/student/classes");
  await expect(student.getByRole("heading", { level: 1, name: "Live classes", exact: true })).toBeVisible();
  await expect(student.getByText("Attended late")).toBeVisible();
  await expect(student.getByText("Your attendance: 100%.")).toBeVisible();
});

test("the teacher schedules a class; students see it once the admin approves", async ({ browser }) => {
  test.setTimeout(90_000);
  const mine = `Root hairs ${stamp}`;
  const since = new Date();
  const page = await login(browser, TEACHER, "/teacher/classes");
  await expect(page.getByRole("heading", { level: 1, name: "Class schedule", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Schedule class", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Schedule a class", exact: true })).toBeVisible();
  await page.getByLabel("Class title").fill(mine);
  await page.getByRole("group", { name: "Batches" }).getByRole("checkbox").first().check();
  await page.getByLabel("Subject", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Meeting link").fill(MEET);
  const when = ist(3 * 86_400_000);
  await page.getByLabel("Starts at").fill(when);
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page).toHaveURL(/\/teacher\/classes\/[a-f0-9]{24}(\?done=class_requested)?$/);
  await expect(page.getByText("Sent to the admin for approval.", { exact: false })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").pop();

  // Not shown to students yet.
  await student.goto("/student/classes");
  await expect(student.getByRole("heading", { level: 1, name: "Live classes", exact: true })).toBeVisible();
  await expect(student.getByRole("heading", { name: mine })).toHaveCount(0);

  await admin.goto("/admin/classes");
  await expect(admin.getByRole("heading", { level: 1, name: "Live classes", exact: true })).toBeVisible();
  await expect(admin.getByText(/waiting for your approval/i).first()).toBeVisible();
  await admin.goto(`/admin/classes/${id}`);
  await expect(admin.getByText(/Scheduled by Tara/)).toBeVisible();
  await admin.getByRole("button", { name: "Approve class" }).click();
  await expect(admin.getByText(/^Approved. Students in its batches can see it now/)).toBeVisible();

  await student.goto("/student/classes");
  await expect(student.getByRole("heading", { level: 1, name: "Live classes", exact: true })).toBeVisible();
  await expect(student.getByRole("heading", { name: mine })).toBeVisible();

  await runScheduler(page.request);
  expect((await latestEmail(page.request, TEACHER, since)).subject).toMatch(/approved/i);

  // A second class at the same time for the same batch is refused.
  await page.goto("/teacher/classes/new");
  await expect(page.getByRole("heading", { level: 1, name: "Schedule a class", exact: true })).toBeVisible();
  await page.getByLabel("Class title").fill(`${mine} again`);
  await page.getByRole("group", { name: "Batches" }).getByRole("checkbox").first().check();
  await page.getByLabel("Subject", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Meeting link").fill(MEET);
  await page.getByLabel("Starts at").fill(when);
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText(new RegExp(`already has "${mine}"`))).toBeVisible();
  await page.close();
});

test("signed-out visitors can't open a class", async ({ request }) => {
  const id = classUrl.split("/").pop();
  const res = await request.get(`/api/classes/${id}/join`, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toContain("/login");
});
