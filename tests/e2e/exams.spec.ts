import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode } from "./helpers/outbox";

// Desktop only: shared seeded accounts. scripts/e2e-server.ts seeds six Biology questions ("E2E exam question N"),
// tests-admin, and tests-student enrolled in the University Entrance batch.

test.describe.configure({ mode: "serial" });

const TITLE = `Cell basics ${Date.now().toString(36)}`;
let admin: Page;
let student: Page;
let testUrl = "";
let attemptId = "";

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

/** On the exam screen: answers the current question with its right or a wrong option. */
async function choose(page: Page, kind: "right" | "wrong") {
  const text = await page.locator("#question-text").innerText();
  const n = text.match(/question (\d+)/)![1];
  await page.getByText(kind === "right" ? `Right answer ${n}` : `Wrong answer ${n}a`, { exact: true }).click();
  return n;
}

test.beforeAll(async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: shared accounts");
  admin = await login(browser, "tests-admin@example.com", "/admin/tests/new");
  admin.on("dialog", (d) => d.accept());
});
test.afterAll(async () => {
  await admin?.close();
  await student?.close();
});

test("admin builds a test from the bank and publishes it", async () => {
  const page = admin;
  await expect(page.getByRole("heading", { level: 1, name: "New test", exact: true })).toBeVisible();
  await page.getByLabel("Title").fill(TITLE);
  await page.getByLabel("Duration (minutes)").fill("30");
  await page.getByRole("checkbox", { name: /University Entrance 2027/ }).check();
  await page.getByLabel("Shuffle questions within sections").uncheck();
  await page.getByLabel("Show correct answers and explanations").selectOption("manual");
  await page.getByRole("button", { name: "Create test" }).click();
  await expect(page).toHaveURL(/\/admin\/tests\/[a-f0-9]{24}\?done=created$/);
  testUrl = page.url().replace(/\?.*$/, "");

  // Marking for the default section.
  await page.getByText("Section name and marking").click();
  const sectionForm = page.locator("details").filter({ hasText: "Section name and marking" });
  await sectionForm.getByLabel("Section name").fill("Biology");
  await sectionForm.getByLabel("Marks per question").fill("4");
  await sectionForm.getByLabel("Marks lost if wrong").fill("1");
  await sectionForm.getByRole("button", { name: "Save section" }).click();
  await expect(page.getByText("+4 for right, −1 for wrong")).toBeVisible();

  // Publishing an empty test is refused.
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Add questions before publishing.")).toBeVisible();

  await page.getByRole("link", { name: "Choose from question bank" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add questions" })).toBeVisible();
  await page.getByLabel("Search").fill("E2E exam question");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByText("6 questions", { exact: true })).toBeVisible();
  await page.getByLabel("Tick all on this page").check();
  await page.getByRole("button", { name: "Add 6 selected" }).click();
  await expect(page.getByText("Added 6 questions.")).toBeVisible();
  await expect(page.getByText("In this test")).toHaveCount(6);

  await page.goto(testUrl);
  await expect(page.getByText("6 questions · +4 for right")).toBeVisible();
  await page.getByRole("button", { name: "Remove question 6" }).click();
  await expect(page.getByText("5 questions · +4 for right")).toBeVisible();
  // Added in the bank's order (newest first): 6, 5, 4, 3, 2 after removing the last. Moving the second up gives 5, 6, …
  const firstRow = page.getByRole("region", { name: "Biology" }).getByRole("listitem").first();
  await expect(firstRow).toContainText("E2E exam question 6");
  await page.getByRole("button", { name: "Move question 2 up" }).click();
  await expect(firstRow).toContainText("E2E exam question 5");

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published. Students in its batches can see it now.")).toBeVisible();
  await expect(page.getByText("Published", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Move question 2 up" })).toHaveCount(0);
});

test("student takes the test: answers save, survive a reload and going offline", async ({ browser }) => {
  student = await login(browser, "tests-student@example.com", "/student/tests");
  const page = student;
  await expect(page.getByRole("heading", { level: 1, name: "Tests" })).toBeVisible();
  const card = page.getByRole("listitem").filter({ hasText: TITLE });
  await expect(card.getByText("Open", { exact: true })).toBeVisible();
  await card.getByRole("link", { name: `Start ${TITLE}` }).click();
  await expect(page.getByText("+4 for each right answer, −1 for each wrong answer")).toBeVisible();
  await page.getByRole("button", { name: "Start test" }).click();
  await expect(page).toHaveURL(/\/exam\/[a-f0-9]{24}$/);
  attemptId = page.url().split("/").pop()!;

  await expect(page.getByRole("timer")).toHaveText(/^(29|30):\d\d$/);
  await expect(page.getByText("Question 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 2: Not visited" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 5: Not visited" })).toBeVisible();
  await choose(page, "right");
  await expect(page.getByText("All answers saved")).toBeVisible();
  await page.getByRole("button", { name: /Save & Next/ }).click();
  await choose(page, "wrong");
  await page.getByRole("button", { name: /Save & Next/ }).click();
  await page.getByRole("button", { name: "Mark for review & Next" }).click();
  await expect(page.getByRole("button", { name: "Question 3: Marked for review" })).toBeVisible();

  // Question 4 is answered offline; it is kept and sent once the connection is back.
  await page.context().setOffline(true);
  await choose(page, "right");
  await expect(page.getByText("Offline: answers kept on this device")).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText("All answers saved")).toBeVisible({ timeout: 15_000 });

  await page.reload();
  await expect(page.getByRole("button", { name: "Question 1: Answered" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 2: Answered" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 3: Marked for review" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 4: Answered" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Question 5: Not visited" })).toBeVisible();

  // On a phone the palette is a drawer.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("complementary", { name: "Question palette" })).toBeHidden();
  await page.getByRole("button", { name: /answered\. Open question palette/ }).click();
  const drawer = page.getByRole("dialog", { name: /Questions · 3 of 5 answered/ });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Question 5: Not visited" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("Question 5", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.getByRole("button", { name: "Submit test" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Submit the test?" });
  await expect(dialog.getByText("Answered", { exact: true }).locator("..")).toContainText("3");
  await expect(dialog.getByText("Unanswered", { exact: true }).locator("..")).toContainText("2");
  await expect(dialog.getByText("Marked", { exact: true }).locator("..")).toContainText("1");
  await dialog.getByRole("button", { name: "Submit test" }).click();

  await expect(page).toHaveURL(new RegExp(`/student/attempts/${attemptId}$`));
  await expect(page.getByRole("heading", { name: "Your score" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your score" })).toContainText("7/20"); // 4 − 1 + 4
  await expect(page.getByRole("region", { name: "Your score" })).toContainText("35%");
  await expect(page.getByText("Correct answers will be shown when your teacher releases them.")).toBeVisible();
  await expect(page.getByText("Correct answer", { exact: true })).toHaveCount(0);

  // The finished attempt can't be reopened.
  await page.goto(`/exam/${attemptId}`);
  await expect(page).toHaveURL(new RegExp(`/student/attempts/${attemptId}$`));
});

test("admin sees the result and releases answers", async () => {
  const page = admin;
  await page.goto(`${testUrl}/results`);
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: "Tanvi Student" });
  await expect(row).toContainText("7");
  await expect(row).toContainText("35%");

  await page.goto(testUrl);
  await expect(page.getByRole("button", { name: "Move back to draft" })).toHaveCount(0); // attempted: questions are fixed
  await page.getByRole("button", { name: "Release answers" }).click();
  await expect(page.getByText("Answers released.")).toBeVisible();

  await student.goto(`/student/attempts/${attemptId}`);
  await expect(student.getByText("Correct answer", { exact: true }).first()).toBeVisible();
  await expect(student.getByText("Because 5 is right.")).toBeVisible();
});
