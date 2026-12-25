import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { openAccountMenu } from "./helpers/account";
import { confirmDialog } from "./helpers/confirm";
import { E2E_PASSWORD } from "./helpers/login";
import { latestEmail, runScheduler } from "./helpers/outbox";

// Desktop only: dedicated seeded accounts (scripts/e2e-server.ts). The teacher teaches Chemistry in the shared course.

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);

async function login(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: shared accounts");
});

test("a student updates their details and photo from Settings", async ({ browser }) => {
  const page = await login(browser, "settings-student@example.com", "/student");
  await openAccountMenu(page, "Account menu for Simran Student");
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings", exact: true })).toBeVisible();
  await page.getByLabel("Your photo").setInputFiles(path.join(__dirname, "fixtures/photo.png"));
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("Address (optional)").fill(`House ${stamp}, Model Town`);
  await page.getByLabel("City").fill("Ludhiana");
  await page.getByLabel("State").fill("Punjab");
  await page.getByLabel("PIN code (optional)").fill("12");
  await page.getByLabel("Current qualification").selectOption("Class 12");
  await page.getByLabel("Stream").selectOption("Non-Medical");
  await page.getByLabel("Course or test series you are interested in").selectOption("PAU CET & BSET Course 2027");
  await page.getByLabel("Target exam").selectOption({ index: 1 });
  await page.getByLabel("Target year").selectOption({ index: 2 });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Enter a 6-digit PIN code")).toBeVisible();
  await page.getByLabel("PIN code (optional)").fill("141002");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Your details are up to date.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Address (optional)")).toHaveValue(`House ${stamp}, Model Town`);
  await expect(page.getByLabel("Stream")).toHaveValue("Non-Medical");
  await expect(page.getByLabel("Course or test series you are interested in")).toHaveValue("PAU CET & BSET Course 2027");
  // The account menu now shows the photo instead of initials.
  await expect(page.getByRole("button", { name: "Account menu for Simran Student" }).locator("img")).toBeVisible();

  // A wrong current password is refused.
  await page.getByLabel("Current password").fill("not-my-password");
  await page.getByLabel("New password", { exact: true }).fill("a-new-password-1");
  await page.getByLabel("Type the new password again").fill("a-new-password-1");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That isn't your current password.")).toBeVisible();
  await page.close();
});

test("a teacher's profile changes wait for the admin, who approves them", async ({ browser }) => {
  test.setTimeout(90_000);
  const since = new Date();
  const teacher = await login(browser, "settings-teacher@example.com", "/teacher/settings");
  await expect(teacher.getByRole("heading", { level: 1, name: "Settings", exact: true })).toBeVisible();
  await teacher.getByRole("button", { name: "Send for approval" }).click();
  await expect(teacher.getByText("Nothing has changed yet.", { exact: false })).toBeVisible();
  await teacher.getByLabel("Title").fill(`Head of Chemistry ${stamp}`);
  await teacher.getByRole("button", { name: "Send for approval" }).click();
  await expect(teacher.getByText("Sent to the admin.", { exact: false })).toBeVisible();
  await expect(teacher.getByRole("heading", { name: "Waiting for the admin" })).toBeVisible();

  const admin = await login(browser, "settings-admin@example.com", "/admin/teachers");
  await expect(admin.getByText("1 teacher has sent profile changes for your approval.", { exact: false })).toBeVisible();
  await admin.getByRole("link", { name: "Satnam Teacher", exact: true }).click();
  await expect(admin.getByRole("heading", { name: "Profile changes waiting for your approval" })).toBeVisible();
  await expect(admin.getByText(`Head of Chemistry ${stamp}`)).toBeVisible();
  await admin.getByRole("button", { name: "Approve changes" }).click();
  await expect(admin.getByText("Approved. Their profile shows the changes now", { exact: false })).toBeVisible();
  await expect(admin.getByLabel("Title")).toHaveValue(`Head of Chemistry ${stamp}`);

  await runScheduler(teacher.request);
  expect((await latestEmail(teacher.request, "settings-teacher@example.com", since)).subject).toBe("Your profile changes are approved");
  await teacher.reload();
  await expect(teacher.getByRole("heading", { name: "Waiting for the admin" })).toHaveCount(0);
  await expect(teacher.getByLabel("Title")).toHaveValue(`Head of Chemistry ${stamp}`);
  await admin.close();
  await teacher.close();
});

test("a teacher sees their courses and runs their subject's chapters and the syllabus", async ({ browser }) => {
  const page = await login(browser, "settings-teacher@example.com", "/teacher/courses");
  await expect(page.getByRole("heading", { level: 1, name: "My courses", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "University Entrance Foundation Course 2027" })).toBeVisible();
  await page.getByRole("link", { name: "Chapters and topics of Chemistry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Chemistry", exact: true })).toBeVisible();
  const chapter = `Mole concept ${stamp}`;
  await page.getByLabel("New chapter name", { exact: true }).fill(chapter);
  await page.getByRole("button", { name: "Add", exact: true }).last().click();
  await expect(page.getByText("Added.")).toBeVisible();
  const row = page.getByRole("listitem").filter({ has: page.locator(`input[value="${chapter}"]`) });
  await expect(row.getByText(/^Added by you/)).toBeVisible();
  await row.getByRole("button", { name: "Delete" }).first().click();
  await confirmDialog(page, "Delete");
  await expect(page.locator(`input[value="${chapter}"]`)).toHaveCount(0);

  await page.goto("/teacher/courses");
  await expect(page.getByRole("heading", { level: 1, name: "My courses", exact: true })).toBeVisible();
  // A box for the subject they teach, and none for the course's other subjects.
  const syllabus = page.getByLabel("Chemistry syllabus", { exact: true });
  if (!(await syllabus.isVisible())) await page.locator("summary", { hasText: /^Syllabus/ }).click(); // closed when it already has topics
  await expect(page.getByLabel(/ syllabus$/)).toHaveCount(1);
  await syllabus.fill(`Atoms ${stamp}\nBonds`);
  await page.getByRole("button", { name: "Save syllabus" }).click();
  await expect(page.getByText("Syllabus saved.", { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Chemistry syllabus", { exact: true })).toHaveValue(`Atoms ${stamp}\nBonds`);
  await page.close();
});
