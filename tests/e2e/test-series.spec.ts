import { expect, test, type Browser, type Page } from "@playwright/test";
import { confirmDialog } from "./helpers/confirm";
import sharp from "sharp";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts. The phone layouts are checked by resizing the same page.
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const SERIES = `Entrance Test Series ${stamp}`;
const TEST = `Full test ${stamp}`;
const COURSE = "University Entrance Foundation Course 2027";
let admin: Page;
let testId = "";

/** Students can be logged in on one device only, so each account keeps its page for the whole file. */
const open = new Map<string, Page>();

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const known = open.get(email);
  if (known) {
    await known.goto(next);
    return known;
  }
  const page = await browser.newPage();
  open.set(email, page);
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

/** Nothing sticks out sideways on a phone. */
async function fitsPhone(page: Page) {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
}

/** Fits a phone; with SHOTS set, also saves pictures of both sizes. */
async function shot(name: string) {
  await fitsPhone(admin);
  if (!process.env.SHOTS) return;
  await admin.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  const size = admin.viewportSize()!;
  await admin.setViewportSize({ width: 390, height: 844 });
  await admin.screenshot({ path: `${process.env.SHOTS}/${name}-phone.png`, fullPage: true });
  await admin.setViewportSize(size);
}

test.beforeAll(async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: shared accounts");
  admin = await login(browser, "series-admin@example.com", "/admin/test-series");
});
test.afterAll(async () => {
  for (const page of open.values()) await page.close();
});

test("admin adds a test series that a course includes", async () => {
  await expect(admin.getByRole("heading", { level: 1, name: "Test series" })).toBeVisible();
  await admin.getByRole("link", { name: "New test series" }).click();
  await admin.getByRole("textbox", { name: "Title" }).fill(SERIES);
  await admin.getByLabel("Exam category").selectOption({ index: 1 });
  await admin.getByRole("group", { name: "Included in these courses" }).getByRole("checkbox", { name: COURSE }).check();
  await admin.getByLabel("What is included").fill("Chapter-wise tests\nFull-length tests");
  await fitsPhone(admin);
  await admin.getByRole("button", { name: "Create test series" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: SERIES })).toBeVisible();
  await expect(admin.getByText(/Hidden from the website/)).toBeVisible();
});

test("a test goes to series and course students unless it is for course students only", async () => {
  await admin.getByRole("navigation").first().getByRole("link", { name: "Tests", exact: true }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
  await shot("tests");
  await admin.getByRole("link", { name: "New test" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "New test" })).toBeVisible();
  await expect(admin.getByRole("radio", { name: /^Test series and course students/ })).toBeChecked();
  const series = admin.getByRole("group", { name: "Which test series?" });
  await expect(series.getByText(`Also for students of ${COURSE}`)).toBeVisible();
  await series.getByRole("checkbox", { name: SERIES }).check();
  await admin.getByRole("radio", { name: /^Course students only/ }).check(); // the other list takes its place
  await expect(series).toBeHidden();
  await expect(admin.getByRole("group", { name: "Which batches?" }).getByRole("checkbox", { name: SERIES })).toHaveCount(0);
  await admin.getByRole("radio", { name: /^Test series and course students/ }).check();
  await expect(series.getByRole("checkbox", { name: SERIES })).toBeChecked(); // still ticked
  await admin.getByRole("textbox", { name: "Title" }).fill(TEST);
  await shot("new-test");
  // A problem in the closed settings opens them.
  await admin.getByLabel("Attempts allowed").evaluate((el: HTMLInputElement) => { el.value = ""; });
  await admin.getByRole("button", { name: "Create test" }).click();
  await expect(admin.getByLabel("Attempts allowed")).toBeVisible();
  await admin.getByLabel("Attempts allowed").fill("1");
  await admin.getByRole("button", { name: "Create test" }).click();
  await expect(admin).toHaveURL(/\/admin\/tests\/[a-f0-9]{24}/);
  testId = admin.url().match(/tests\/([a-f0-9]{24})/)![1];

  await admin.getByRole("link", { name: "Type new questions" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Type questions" })).toBeVisible();
  await admin.getByRole("combobox", { name: "Subject", exact: true }).selectOption({ label: "Biology" });
  await admin.getByRole("textbox", { name: "Question", exact: true }).fill(`Typed here ${stamp}`);
  for (const [l, text] of [["A", "Yes"], ["B", "No"]]) await admin.getByRole("textbox", { name: `Option ${l} text` }).fill(text);
  await admin.getByRole("radio", { name: "Option A is correct" }).check();
  await shot("type-questions");
  await admin.getByRole("button", { name: "Add to the test" }).click();
  await expect(admin.getByText("Question added to the test.")).toBeVisible();
  await expect(admin.getByText(`Typed here ${stamp}`)).toBeVisible();
  await shot("test");

  await admin.goto(`/admin/test-series/tests/${testId}?done=created`); // links from before the lists were joined
  await expect(admin).toHaveURL(new RegExp(`/admin/tests/${testId}`));
  await admin.getByRole("button", { name: "Publish" }).click();
  await confirmDialog(admin, "Publish");
  await expect(admin.getByText("Published. Its students can see it now.")).toBeVisible();

  await admin.goto("/admin/tests");
  await expect(admin.getByRole("link", { name: TEST })).toBeVisible();
  const who = admin.getByRole("navigation", { name: "Who gets the test" });
  await who.getByRole("link", { name: "Course students only" }).click();
  await expect(admin).toHaveURL(/who=course/);
  await expect(admin.getByRole("link", { name: TEST })).toHaveCount(0);
  await admin.getByRole("navigation", { name: "Test status" }).getByRole("link", { name: "Drafts" }).click();
  await expect(admin).toHaveURL(/status=draft&who=course/); // the filter stays on the other tabs
  await admin.goto("/admin/test-series");
  await expect(admin.getByRole("listitem").filter({ hasText: SERIES }).getByText(`Included in ${COURSE}`)).toBeVisible();
  await fitsPhone(admin);
});

test("a full paper starts with its sections, marks and time", async () => {
  await admin.goto("/admin/tests/new");
  await admin.getByText("Making a full paper?").click();
  await admin.getByRole("link", { name: /^PPMET 100 questions, 100 marks, 2 hours/ }).click();
  await expect(admin.getByLabel("Duration (minutes)")).toHaveValue("120");
  await expect(admin.getByLabel("Add option E: I don't know / skip")).toBeChecked();
  await fitsPhone(admin);
  await admin.screenshot({ path: test.info().outputPath("patterns.png"), fullPage: true });
  await admin.getByLabel("Title").fill(`PPMET paper ${stamp}`);
  await admin.getByRole("checkbox", { name: SERIES }).check();
  await admin.getByRole("button", { name: "Create test" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: `PPMET paper ${stamp}` })).toBeVisible();
  await expect(admin.getByRole("heading", { level: 3, name: "Nursing Aptitude" })).toBeVisible();
  await expect(admin.getByText("0 of 20 questions")).toHaveCount(5);
  await admin.getByRole("button", { name: "Publish" }).click();
  await expect(admin.getByRole("dialog")).toContainText("Physics has 0 of 20 questions.");
  await admin.keyboard.press("Escape");
});

test("a whole test is made from an Excel or CSV file", async () => {
  await admin.goto("/admin/tests");
  await admin.getByRole("link", { name: "Upload from Excel", exact: true }).first().click();
  await expect(admin.getByRole("heading", { level: 1, name: "Upload a test" })).toBeVisible();
  const [download] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("link", { name: "Excel template" }).click()]);
  expect(download.suggestedFilename()).toBe("aimers-test-template.xlsx");

  const csv = (title: string, correct: string) => ({
    name: "test.csv", mimeType: "text/csv",
    buffer: Buffer.from(`test_title,test_series,duration_minutes,opens_at,subject,question,option_a,option_b,correct,marks\n${title},${SERIES},45,10/01/2099 10:00 AM,Biology,Upload one ${stamp},Yes,No,A,4\n,,,,Biology,Upload two ${stamp},Yes,No,${correct},\n`),
  });
  await admin.getByLabel("Excel or CSV file").setInputFiles(csv(`Uploaded ${stamp}`, "D"));
  await admin.getByRole("button", { name: "Check file" }).click();
  await expect(admin.getByText("Correct answer is D, but there is no option D.")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Create draft test" })).toHaveCount(0);

  await admin.getByLabel("Excel or CSV file").setInputFiles(csv(`Uploaded ${stamp}`, "B"));
  await admin.getByRole("button", { name: "Check file" }).click();
  await expect(admin.getByText(/10 Jan(uary)? 2099/)).toBeVisible();
  await fitsPhone(admin);
  await admin.getByRole("button", { name: "Create draft test" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: `Uploaded ${stamp}` })).toBeVisible();
  await expect(admin.getByText("Test made from your file.")).toBeVisible();
  await expect(admin.getByText(`Upload two ${stamp}`)).toBeVisible();
});

test("admin gives only the series, and the student gets its tests and nothing else", async ({ browser }) => {
  await admin.goto("/admin/students?q=series-buyer%40example.com");
  await admin.getByRole("link", { name: "Bani Series" }).click();
  const series = admin.getByRole("group", { name: "Test series" });
  await expect(series.getByText(`already included in ${COURSE}`)).toBeVisible();
  await series.getByRole("checkbox", { name: new RegExp(SERIES) }).check();
  await fitsPhone(admin);
  await admin.getByRole("button", { name: "Grant access" }).click();
  await expect(admin.getByText(/Access granted|now has access|given/i).first()).toBeVisible();
  await expect(admin.getByText(/Lifetime access/).first()).toBeVisible(); // no date chosen

  const buyer = await login(browser, "series-buyer@example.com", "/student/tests");
  await expect(buyer.getByRole("link", { name: `Start ${TEST}` })).toBeVisible();
  await buyer.goto("/student/courses");
  await buyer.getByRole("link", { name: SERIES }).click();
  const main = buyer.getByRole("main");
  await expect(main.getByText("Test series: its tests, results and analysis")).toBeVisible();
  await expect(main.getByRole("link", { name: `Start ${TEST}` })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Schedule" })).toHaveCount(0); // none uploaded yet
  await expect(main.getByText("Recorded lectures")).toHaveCount(0);
  await expect(main.getByText("Live classes")).toHaveCount(0);
  await fitsPhone(buyer);
});

test("a student of the course gets the series test without any extra step", async ({ browser }) => {
  const student = await login(browser, "series-course@example.com", "/student/tests");
  await expect(student.getByRole("region", { name: "Available now" }).getByRole("link", { name: `Start ${TEST}` })).toBeVisible();
  await student.goto("/student/courses");
  const included = student.getByRole("region", { name: "Test series" });
  await expect(included.getByText(`Included in ${COURSE}`).first()).toBeVisible();
  await included.getByRole("link", { name: SERIES }).click();
  await expect(student.getByRole("heading", { level: 1, name: SERIES })).toBeVisible();
  await fitsPhone(student);
});

test("a visitor finds the published series and chooses it", async ({ browser }) => {
  await admin.goto("/admin/test-series");
  await admin.getByRole("listitem").filter({ hasText: SERIES }).getByRole("link", { name: /^Edit series/ }).click();
  await admin.getByRole("checkbox", { name: /Published/ }).check();
  await admin.getByRole("button", { name: "Save", exact: false }).click();
  await expect(admin.getByText("Test series saved.")).toBeVisible();

  const page = await browser.newPage();
  await page.goto("/test-series");
  const card = page.getByRole("article").filter({ hasText: SERIES });
  await expect(card.getByText("1 test", { exact: true })).toBeVisible();
  await expect(card.getByText("Full-length tests")).toBeVisible();
  expect(await page.content()).not.toContain("₹");
  await fitsPhone(page);
  const href = (await card.getByRole("link", { name: /View details/ }).getAttribute("href"))!;

  await page.goto(href.replace("/test-series/", "/courses/")); // a series opened as a course
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole("heading", { level: 1, name: SERIES })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: TEST }).getByText("Opens when you enrol")).toBeAttached();
  await expect(page.getByRole("link", { name: COURSE })).toHaveCount(0); // its exam is hidden, so its page doesn't exist
  await fitsPhone(page);

  await page.getByRole("complementary").getByRole("button", { name: "Enrol" }).click();
  await expect(page.getByRole("dialog").getByText("back to this test series.")).toBeVisible();
  await page.getByRole("dialog").getByRole("link", { name: "Create account" }).click();
  await expect(page.getByText(`Selected test series: ${SERIES}`)).toBeVisible();
  await expect(page.getByLabel("Course or test series you are interested in")).toHaveValue(SERIES);
  await expect(page.getByText("your tests open.").filter({ visible: true })).toHaveCount(1);

  await page.close();
});

test("enrolling asks for the test series only, and a course student is told they have it", async ({ browser }) => {
  const slug = SERIES.toLowerCase().replaceAll(" ", "-");
  const visitor = await browser.newPage();
  await visitor.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "WhatsApp" }));
  await visitor.goto(`/login?next=${encodeURIComponent(`/student/enrol/${slug}`)}`);
  await visitor.getByLabel("Email address").fill("series-visitor@example.com");
  await visitor.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await visitor.getByRole("button", { name: "Log in", exact: true }).click();
  await visitor.waitForURL(/wa\.me|whatsapp\.com/);
  expect(decodeURIComponent(visitor.url())).toContain(`I want to enrol in ${SERIES} (test series only).`);
  await visitor.close();

  await admin.goto("/admin/enrolments");
  await expect(admin.getByRole("row").filter({ hasText: "Vani Visitor" }).getByText("Test series", { exact: true })).toBeVisible();
  if (process.env.SHOTS) await admin.screenshot({ path: `${process.env.SHOTS}/enrolments-new-${test.info().project.name}.png`, fullPage: true });

  const student = await login(browser, "series-course@example.com", `/student/enrol/${slug}`);
  await expect(student.getByText("You already have this test series.")).toBeVisible();
  await expect(student.getByRole("link", { name: "Go to my tests" })).toBeVisible();
});

test("a banner shows on the card and the details page", async ({ browser }) => {
  await admin.goto("/admin/test-series");
  await admin.getByRole("listitem").filter({ hasText: SERIES }).getByRole("link", { name: /^Edit/ }).click();
  await admin.getByLabel("Banner (optional)").setInputFiles("docs/banners/pau-test-series-2027.webp");
  await admin.getByRole("button", { name: "Save test series" }).click();
  await expect(admin.getByText("Test series saved.")).toBeVisible();
  const visitor = await browser.newPage();
  await visitor.goto("/test-series");
  const card = visitor.getByRole("article").filter({ has: visitor.getByRole("heading", { name: SERIES, exact: true }) });
  await expect(card.locator("img")).toHaveCount(1);
  if (process.env.SHOTS) { await card.scrollIntoViewIfNeeded(); await visitor.waitForTimeout(1500); await card.screenshot({ path: `${process.env.SHOTS}/series-card.png` }); }
  await visitor.goto(`/test-series/${SERIES.toLowerCase().replaceAll(" ", "-")}`);
  const image = visitor.getByRole("img", { name: `${SERIES} banner` });
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await fitsPhone(visitor);
  await visitor.close();
});

test("the schedule image shows on the website and dashboard, or on the dashboard only", async ({ browser }) => {
  const slug = SERIES.toLowerCase().replaceAll(" ", "-");
  const buffer = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#ddd" } }).png().toBuffer();
  await admin.goto("/admin/test-series");
  await admin.getByRole("listitem").filter({ hasText: SERIES }).getByRole("link", { name: /^Upload schedule/ }).click();
  await admin.getByLabel("Upload schedule").setInputFiles({ name: "schedule.png", mimeType: "image/png", buffer });
  await expect(admin.getByText("Page added.")).toBeVisible();
  await admin.getByLabel("Add another page").setInputFiles({ name: "schedule-2.png", mimeType: "image/png", buffer });
  await expect(admin.getByRole("img", { name: /schedule, page 2/ })).toBeVisible();
  await fitsPhone(admin);

  const visitor = await browser.newPage();
  await visitor.goto(`/test-series/${slug}`);
  await expect(visitor.getByRole("img", { name: `${SERIES} schedule, page 1 of 2` })).toBeVisible();
  await fitsPhone(visitor);

  await admin.getByRole("button", { name: "Remove page 2" }).click();
  await confirmDialog(admin, "Remove");
  await expect(admin.getByRole("img", { name: /schedule, page 2/ })).toHaveCount(0);
  await admin.getByRole("button", { name: "Hide from website" }).click();
  await expect(admin.getByText("Not shown on the website", { exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Tests in this series" })).toBeVisible();
  await expect(visitor.getByRole("heading", { name: "Test schedule", exact: true })).toHaveCount(0);
  await visitor.close();

  const buyer = await login(browser, "series-buyer@example.com", "/student/courses");
  await buyer.getByRole("link", { name: SERIES }).click();
  const image = buyer.getByRole("img", { name: `${SERIES} schedule`, exact: true });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200);
  await expect(buyer.getByRole("link", { name: "Download" })).toHaveAttribute("download", `${slug}-schedule.webp`);
  await fitsPhone(buyer);
});
