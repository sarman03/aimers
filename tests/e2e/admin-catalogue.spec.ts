import path from "node:path";
import { confirmDialog } from "./helpers/confirm";
import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// Next keeps recently visited pages mounted but hidden (React Activity), so the DOM can hold a hidden copy of a
// form. Role queries skip hidden elements; getByLabel does not. This spec therefore finds fields by role with exact
// names, and waits for each page's heading before touching its form.

test.describe.configure({ mode: "serial" });

const ADMIN = "catalog-admin@example.com";
const stamp = Date.now().toString(36);
const CATEGORY = `Bank Exams ${stamp}`;
const FACULTY = `Ravi Teacher ${stamp}`;
const COURSE = `Bank PO Course ${stamp}`;
const COURSE_SLUG = `bank-po-course-${stamp}`;

let page: Page;

const heading = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const textbox = (name: string) => page.getByRole("textbox", { name, exact: true });
const number = (name: string) => page.getByRole("spinbutton", { name, exact: true });

test.beforeAll(async ({ browser }, info) => {
  // One run is enough: the admin account is shared and login codes are throttled per email.
  test.skip(info.project.name !== "desktop", "desktop only");
  page = await browser.newPage();
  await page.goto("/login?next=%2Fadmin");
  await page.getByLabel("Email address").fill(ADMIN);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test.afterAll(async () => page?.close());

test("signed-out visitors cannot open admin screens", async ({ browser }) => {
  const anon = await browser.newPage();
  await anon.goto("/admin/courses");
  await expect(anon).toHaveURL(/\/login\?next=%2Fadmin%2Fcourses$/);
  await anon.close();
});

test("create an exam category and see it on the website", async () => {
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Exam categories" }).click();
  await expect(heading("Exam categories")).toBeVisible();
  await page.getByRole("link", { name: "New category" }).click();
  await expect(heading("New exam category")).toBeVisible();
  await textbox("Name").fill(CATEGORY);
  await textbox("Short name").fill("Bank");
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page.getByText("Created.")).toBeVisible();
  await expect(page.getByRole("link", { name: CATEGORY, exact: true })).toBeVisible();

  await page.goto(`/exams/bank-exams-${stamp}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(CATEGORY);
});

test("create a teacher with a photo, then edit them", async () => {
  await page.goto("/admin/teachers/new");
  await expect(heading("New teacher")).toBeVisible();
  await page.getByRole("button", { name: "Photo", exact: true }).setInputFiles(path.join(__dirname, "fixtures/photo.png"));
  await textbox("Full name").fill(FACULTY);
  await textbox("Title").fill("Quantitative Aptitude");
  await page.getByRole("button", { name: "Create teacher" }).click();
  await expect(page).toHaveURL(/\/admin\/teachers\/[a-f0-9]{24}(\?done=created)?$/);
  await expect(page.getByText("Created.")).toBeVisible();

  // No login was asked for, so the list says so; editing changes the title and keeps the photo.
  await page.goto("/admin/teachers");
  await expect(page.getByRole("row", { name: new RegExp(FACULTY) })).toContainText("No login");
  await page.getByRole("link", { name: `Edit ${FACULTY}` }).click();
  await expect(heading(FACULTY)).toBeVisible();
  await textbox("Title").fill("Reasoning");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin\/teachers(\?done=saved)?$/);
  await expect(page.getByRole("row", { name: new RegExp(FACULTY) })).toContainText("Reasoning");

  await page.goto("/about#faculty");
  // Scoped to the faculty grid: the About page can also show the first profile in its founder frame.
  const img = page.locator("#faculty").getByRole("img", { name: FACULTY, exact: true });
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", /media/);
});

test("create a course with a batch, publish it, then hide it", async () => {
  await page.goto("/admin/courses/new");
  await expect(heading("New course")).toBeVisible();
  await textbox("Course title").fill(COURSE);
  await page.getByRole("combobox", { name: "Exam category" }).selectOption({ label: CATEGORY });
  await textbox("Short description").fill("Complete preparation for bank PO exams.");
  await number("Price (₹)").fill("4999");
  await number("MRP (₹, optional)").fill("3999");
  // A box opens for each ticked subject; unticking hides it and ticking again brings back what was typed.
  const subject = (name: string) => page.getByRole("checkbox", { name, exact: true });
  await expect(page.getByRole("textbox", { name: / syllabus$/ })).toHaveCount(0);
  await subject("Biology").check();
  await subject("Chemistry").check();
  await expect(page.getByRole("textbox", { name: / syllabus$/ })).toHaveCount(2);
  await textbox("Biology syllabus").fill("Cells\nGenetics");
  await textbox("Chemistry syllabus").fill("Atoms\nSeating arrangement");
  await subject("Biology").uncheck();
  await expect(textbox("Biology syllabus")).toHaveCount(0);
  await subject("Biology").check();
  await expect(textbox("Biology syllabus")).toHaveValue("Cells\nGenetics");
  await page.getByRole("checkbox", { name: FACULTY, exact: true }).check();
  await page.getByRole("button", { name: "Create course" }).click();
  // MRP below price is rejected, focus moves to it, and what was typed is kept
  await expect(page.getByText("MRP must be at least the price")).toBeVisible();
  await expect(number("MRP (₹, optional)")).toBeFocused();
  await expect(textbox("Course title")).toHaveValue(COURSE);

  await number("MRP (₹, optional)").fill("6999");
  await page.getByRole("checkbox", { name: "Published (visible on the website)" }).check();
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(heading(COURSE)).toBeVisible();
  await expect(page.getByText("Created.")).toBeVisible();

  const addBatch = page.locator("section", { has: page.getByRole("heading", { name: "Batches", exact: true }) }).locator("form").last();
  await addBatch.getByRole("textbox", { name: "Batch name", exact: true }).fill("Morning batch");
  await addBatch.getByLabel("Start date").fill("2027-01-10");
  await addBatch.getByLabel("Exam date").fill("2099-05-12");
  await addBatch.getByRole("button", { name: "Add batch" }).click();
  await expect(page.getByText("Batch added.")).toBeVisible();

  await page.goto(`/courses/${COURSE_SLUG}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(COURSE);
  await expect(page.getByText(/₹|4,999/)).toHaveCount(0); // the price stays in the admin panel
  await expect(page.getByText("Morning batch").first()).toBeVisible();
  await expect(page.getByText(FACULTY).first()).toBeVisible();
  await expect(page.locator("main summary")).toHaveText(["Biology", "Chemistry"]);
  await page.locator("main summary", { hasText: "Chemistry" }).click();
  await expect(page.getByText("Seating arrangement")).toBeVisible();

  // Unticking a subject that has a syllabus asks first, then removes it.
  await page.goBack();
  await expect(heading(COURSE)).toBeVisible();
  await page.getByRole("checkbox", { name: "Biology", exact: true }).uncheck();
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByRole("dialog", { name: "Remove the Biology syllabus?" })).toBeVisible();
  await confirmDialog(page, "Save and remove");
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();
  expect(await (await page.request.get(`/courses/${COURSE_SLUG}`)).text()).not.toContain("Genetics");
  await page.reload();
  await expect(heading(COURSE)).toBeVisible();
  await page.getByRole("checkbox", { name: "Published (visible on the website)" }).uncheck();
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();
  const res = await page.request.get(`/courses/${COURSE_SLUG}`);
  expect(res.status()).toBe(404);
});

test("a category with courses cannot be deleted", async () => {
  await page.goto("/admin/exam-categories");
  await expect(heading("Exam categories")).toBeVisible();
  await page.getByRole("link", { name: CATEGORY, exact: true }).click();
  await expect(heading(CATEGORY)).toBeVisible();
  await page.getByRole("button", { name: "Delete category" }).click();
  await confirmDialog(page, "Delete category");
  await expect(page.getByRole("alert").filter({ hasText: "This category has 1 course" })).toBeVisible();
});

test("clicking a menu item or saving shows that something is happening", async () => {
  await page.goto("/admin/subjects/new");
  await expect(heading("New subject")).toBeVisible();
  // Hold every request back for a second, like a slow connection.
  await page.route("**/admin/**", async (route) => { await new Promise((r) => setTimeout(r, 1000)); await route.continue(); });

  const item = page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Enquiries" });
  await item.click();
  await expect(page.getByRole("progressbar", { name: "Loading page" })).toBeVisible({ timeout: 700 });
  await expect(item).toHaveAttribute("data-busy", "", { timeout: 300 });
  await expect(page).toHaveURL(/\/admin\/enquiries$/);
  await expect(page.getByRole("progressbar", { name: "Loading page" })).toHaveCount(0);
  await expect(item).not.toHaveAttribute("data-busy");

  await page.goto("/admin/subjects/new");
  await textbox("Subject name").fill(`Busy ${Date.now().toString(36)}`);
  const save = page.locator("main form:visible button[type=submit]").first();
  await save.click();
  await expect(save).toHaveAttribute("data-busy", "", { timeout: 700 });
  await expect(page.getByText("Created.")).toBeVisible();
  await page.unroute("**/admin/**");
});
