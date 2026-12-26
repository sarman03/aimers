import { expect, test, type Browser, type Page } from "@playwright/test";
import { confirmDialog } from "./helpers/confirm";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts. The phone layouts are checked by resizing the same page.
test.describe.configure({ mode: "serial" });

const PPMET = "/courses/ppmet-complete-course-2027";
const SERIES = "/test-series/ppmet-nursing-test-series-2027";
const FILE = "docs/schedules/fateh-2027-class-xi.csv";
const WEEK = "/student/calendar?view=week&date=2027-01-18";

/** Students can be logged in on one device only, so each account keeps its page for the whole file. */
const open = new Map<string, Page>();
async function login(browser: Browser, who: "admin" | "teacher" | "course" | "series", next: string): Promise<Page> {
  const known = open.get(who);
  if (known) {
    await known.goto(next);
    return known;
  }
  const page = await browser.newPage();
  open.set(who, page);
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(`plan-${who}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

/** Nothing sticks out sideways on a phone. With SHOTS set, keeps a picture of both widths. */
async function fits(page: Page, name: string, part?: string) {
  const shot = async (kind: string) => {
    if (!process.env.SHOTS) return;
    const path = `${process.env.SHOTS}/plan-${name}-${kind}.png`;
    if (part) await page.locator("section", { has: page.getByRole("heading", { name: part, exact: true }) }).screenshot({ path });
    else await page.screenshot({ path });
  };
  await shot("desktop");
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot("phone");
  await page.setViewportSize(size);
}

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only: shared accounts"));
test.afterAll(async () => {
  for (const page of open.values()) await page.close();
});

test("an admin uploads the whole schedule after checking it", async ({ browser }) => {
  test.setTimeout(120_000);
  const admin = await login(browser, "admin", "/admin/study-plan");
  await expect(admin.getByRole("heading", { level: 1, name: "Study plan" })).toBeVisible();
  await expect(admin.getByText("Nothing planned this month")).toBeVisible();
  await admin.getByRole("link", { name: "Upload from Excel" }).click();
  await admin.getByLabel("Excel or CSV file").setInputFiles({ name: "wrong.csv", mimeType: "text/csv", buffer: Buffer.from("kind,subject,title,from,for\nClasses,Botany,Cell,12/01/2027,Nobody") });
  await admin.getByRole("button", { name: "Check file" }).click();
  await expect(admin.getByText("1 row has a problem")).toBeVisible();
  await expect(admin.getByRole("button", { name: /to the plan/ })).toHaveCount(0);
  await admin.getByLabel("Excel or CSV file").setInputFiles(FILE);
  await admin.getByRole("button", { name: "Check file" }).click();
  await expect(admin.getByText("No problems found in 152 entries.")).toBeVisible();
  await fits(admin, "upload");
  await admin.getByRole("button", { name: "Add 152 entries to the plan" }).click();
  await expect(admin.getByText("152 entries added to the study plan.")).toBeVisible();
  await expect(admin).toHaveURL(/month=2027-01/);
  await expect(admin.getByRole("listitem").filter({ has: admin.getByRole("heading", { name: /Monday 25 January 2027/ }) })).toContainText("3 tests this day");
  await fits(admin, "staff");
});

test("visitors see it on the course page and the test series page", async ({ page }) => {
  await page.goto(PPMET);
  const section = page.locator("section", { has: page.getByRole("heading", { name: "Class schedule" }) });
  await expect(section.getByRole("heading", { name: "Chapters this week" })).toBeVisible();
  await expect(section.getByText("Biological Classification", { exact: true })).toBeVisible();
  await fits(page, "week", "Class schedule");
  await section.getByRole("button", { name: "By subject" }).click();
  await expect(section.getByRole("button", { name: "Mathematics" })).toHaveCount(0); // PPMET has no maths
  await section.getByRole("button", { name: "Biology" }).click();
  const unit = section.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Plant Kingdom & Animal Kingdom" }) });
  for (const text of ["18 to 20 January", "Sat 23 January", "Sun 24 January, time soon", "Biology Test 2"]) await expect(unit.getByText(text, { exact: true })).toBeVisible();
  await fits(page, "subject", "Class schedule");
  await section.getByRole("button", { name: "All tests" }).click();
  await expect(section.getByText(/^Biology Test 2$/)).toBeVisible();
  await expect(section.getByText("Plant Kingdom", { exact: true })).toHaveCount(0);
  await fits(page, "tests", "Class schedule");
  await section.getByRole("button", { name: "Full schedule" }).click();
  await expect(section.getByRole("heading", { name: "February 2027" })).toBeVisible();
  await fits(page, "full", "Class schedule");

  await page.goto(SERIES);
  const series = page.locator("section", { has: page.getByRole("heading", { name: "Test schedule", exact: true }) });
  await expect(series.getByRole("button", { name: "All tests" })).toHaveAttribute("aria-pressed", "true");
  await expect(series.getByText("Biology Test 1", { exact: true })).toBeVisible();
  await expect(page.getByText("32 tests scheduled").first()).toBeVisible();
  await expect(page.getByText("Tests are being added")).toHaveCount(0);
  const pattern = page.locator("section", { has: page.getByRole("heading", { name: "Full test pattern" }) });
  await expect(pattern.getByText("100 questions, 100 marks, 2 hours")).toBeVisible();
  await expect(pattern.getByRole("row", { name: "Nursing Aptitude 20 20 0" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Subjects covered" })).toBeVisible();
  await fits(page, "series");
  await expect(series.getByText("Extra day for revision and doubts")).toHaveCount(0);
});

test("a series student sees tests only; a course student sees the classes too", async ({ browser }) => {
  const series = await login(browser, "series", WEEK);
  await expect(series.getByRole("link", { name: /^Planned test, Chemistry Test 1,/ }).filter({ visible: true })).toBeVisible();
  await expect(series.getByRole("link", { name: /^Classes, / })).toHaveCount(0);
  await series.getByRole("link", { name: /^Planned test, Chemistry Test 1,/ }).filter({ visible: true }).click();
  await expect(series.getByRole("dialog").getByText("To be announced")).toBeVisible();
  const course = await login(browser, "course", WEEK);
  await expect(course.getByRole("link", { name: /^Planned test, Chemistry Test 1,/ }).filter({ visible: true })).toBeVisible();
  await expect(course.getByRole("link", { name: /^Classes, Plant Kingdom,/ }).filter({ visible: true })).toBeVisible();
  await fits(course, "calendar-week");
  await course.goto(WEEK.replace("week", "month"));
  await fits(course, "calendar-month");
  await course.goto("/student/courses");
  await course.getByRole("link", { name: /PPMET & Nursing Course 2027/ }).first().click();
  await expect(course.getByRole("heading", { name: "Schedule", exact: true })).toBeVisible();
  await course.getByRole("button", { name: "By subject" }).click();
  await fits(course, "dashboard");
});

test("a teacher moves a test, makes it, and the real test takes its place", async ({ browser }) => {
  test.setTimeout(90_000);
  const teacher = await login(browser, "teacher", "/teacher/study-plan?month=2027-01");
  await expect(teacher.getByRole("link", { name: "Edit Chemistry Test 1" })).toHaveCount(0); // not their subject
  await teacher.getByRole("link", { name: "Edit Biology Test 1", exact: true }).click();
  await teacher.getByLabel("First day").fill("2027-01-19");
  await teacher.getByRole("button", { name: "Save changes" }).click();
  await expect(teacher.getByText("Saved.")).toBeVisible();
  const student = await login(browser, "series", "/student/calendar?view=day&date=2027-01-19");
  await expect(student.getByRole("link", { name: /^Planned test, Biology Test 1,/ })).toBeVisible();

  await teacher.goto("/teacher/tests");
  const next = teacher.getByRole("region", { name: "Next in the study plan" });
  await expect(next.getByRole("link", { name: /^Make test: Chemistry/ })).toHaveCount(0);
  await fits(teacher, "next");
  await next.getByRole("link", { name: "Make test: Biology Test 1", exact: true }).click();
  await expect(teacher.getByRole("textbox", { name: "Title" })).toHaveValue("Biology Test 1");
  await expect(teacher.getByLabel("Opens")).toHaveValue("2027-01-19T10:00");
  await expect(teacher.getByRole("checkbox", { name: "PPMET & Nursing Test Series 2027" })).toBeChecked();
  await fits(teacher, "make");
  await teacher.getByLabel("Opens").fill("2027-01-19T16:30");
  await teacher.getByRole("button", { name: "Create test" }).click();
  await expect(teacher).toHaveURL(/\/teacher\/tests\/[a-f0-9]{24}/);
  const testUrl = new URL(teacher.url()).pathname;
  await teacher.goto(`${testUrl}/add?q=E2E+exam`);
  await teacher.getByRole("checkbox", { name: /E2E exam question 1/ }).check();
  await teacher.getByRole("button", { name: /^Add/ }).first().click();
  await expect(teacher.getByText("Added 1 question.")).toBeVisible();
  await teacher.goto(testUrl);
  await teacher.getByRole("button", { name: "Publish" }).click();
  await confirmDialog(teacher, "Publish");
  await expect(teacher.getByText("Published. Its students can see it now.")).toBeVisible();

  await teacher.goto("/teacher/tests");
  await expect(teacher.getByRole("link", { name: "Biology Test 1", exact: true })).toBeVisible();
  await expect(next.getByRole("link", { name: "Make test: Biology Test 1", exact: true })).toHaveCount(0);

  await student.reload();
  await expect(student.getByRole("link", { name: /^Test, Biology Test 1, Opens 19 Jan/ })).toBeVisible();
  await expect(student.getByRole("link", { name: /^Planned test, Biology Test 1,/ })).toHaveCount(0);
  const page = await browser.newPage();
  await page.goto(PPMET);
  await page.getByRole("button", { name: "By subject" }).click();
  await page.getByRole("button", { name: "Biology" }).click();
  await expect(page.getByText("Tue 19 January, 4:30 pm")).toBeVisible(); // the same step, now with its time
  await page.close();
  await teacher.goto("/teacher/study-plan?month=2027-01");
  await expect(teacher.getByRole("link", { name: "Open test (published)" })).toBeVisible();
});
