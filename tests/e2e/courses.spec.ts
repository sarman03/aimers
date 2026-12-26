import { expect, test } from "@playwright/test";

test("course detail shows validity, batch and syllabus, never a price, and Enrol asks for an account first", async ({ page }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  expect(await page.content()).not.toMatch(/₹|9,999|"price"/);
  await expect(page.getByText("1 year access from the date of activation.")).toBeVisible();
  await expect(page.getByText("10 months")).toHaveCount(0);
  await expect(page.getByText("Fateh Batch 2027").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Syllabus" })).toBeVisible();
  const enrol = page.getByRole("button", { name: "Enrol", exact: true }).filter({ visible: true }).first();
  const dialog = page.getByRole("dialog", { name: "Create an account first" });
  await expect(page.getByText("How to join").filter({ visible: true })).toHaveCount(1);
  await enrol.click();
  await expect(dialog.getByText("Our team tells you the exact fee before you pay.")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await enrol.click();
  await dialog.getByRole("link", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/register\?next=%2Fstudent%2Fenrol%2Fpau-cet-complete-course-2027/);
  await page.goBack();
  await enrol.click();
  await dialog.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent%2Fenrol%2Fpau-cet-complete-course-2027/);
  // New students keep their course when they register instead.
  await expect(page.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/register?next=%2Fstudent%2Fenrol%2Fpau-cet-complete-course-2027");
});

test("the syllabus lists chapters one under the other, by class", async ({ page }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  await page.locator("summary", { hasText: "Mathematics" }).click();
  const maths = page.locator("details").filter({ has: page.locator("summary", { hasText: "Mathematics" }) });
  await expect(maths.getByRole("heading", { level: 3 })).toHaveText(["Class 11", "Class 12"]);
  await expect(maths.getByRole("list").first().getByRole("listitem")).toHaveText(["1.Sets", "2.Relations and Functions", "3.Trigonometric Functions"]);
  const [first, second] = [await maths.getByText("Sets").boundingBox(), await maths.getByText("Relations and Functions").boundingBox()];
  expect(second!.y).toBeGreaterThan(first!.y);
  expect(second!.x).toBe(first!.x);
  await maths.screenshot({ path: test.info().outputPath("syllabus.png") });
});

test("each course names its own exam in the practice highlight", async ({ page }) => {
  await page.goto("/courses/ppmet-complete-course-2027");
  await expect(page.getByText("PPMET-based practice", { exact: true })).toBeVisible();
  await page.goto("/courses/pau-cet-complete-course-2027");
  await expect(page.getByText("CET-based practice", { exact: true })).toBeVisible();
});

test("mobile shows a sticky enrol bar; desktop does not", async ({ page, isMobile }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  const bar = page.locator("[data-mobile-cta]");
  if (isMobile) {
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("button", { name: "Enrol", exact: true })).toBeVisible();
  } else {
    await expect(bar).toBeHidden();
  }
});

test("exam category page lists only its courses", async ({ page }) => {
  await page.goto("/exams/ppmet");
  await expect(page.getByRole("link", { name: /PPMET & Nursing Course 2027/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /PAU CET & BSET Course 2027/ })).toHaveCount(0);
});

test("unknown course and category return 404", async ({ page }) => {
  expect((await page.goto("/courses/does-not-exist"))?.status()).toBe(404);
  expect((await page.goto("/exams/does-not-exist"))?.status()).toBe(404);
});

test("the offer ribbon sits above the header and course cards show no price", async ({ page }) => {
  await page.goto("/courses");
  const ribbon = page.getByRole("link", { name: /One Enrolment, Complete Access/ });
  await expect(ribbon).toBeVisible();
  expect((await ribbon.boundingBox())!.y).toBeLessThan((await page.getByRole("banner").boundingBox())!.y);
  expect(await ribbon.evaluate((a) => a.scrollWidth <= a.clientWidth)).toBe(true); // nothing cut off
  expect(await page.content()).not.toContain("₹");
});

test("login and register name the course the visitor chose, and only a real one", async ({ page }) => {
  for (const path of ["/login", "/register"]) {
    await page.goto(`${path}?next=${encodeURIComponent("/student/enrol/pau-cet-complete-course-2027")}`);
    await expect(page.getByText("Selected course: PAU CET & BSET Course 2027")).toBeVisible();
    await expect(page.getByText("How to join").filter({ visible: true })).toHaveCount(1);
    await page.goto(`${path}?next=${encodeURIComponent("/student/enrol/not-a-course")}`);
    await expect(page.getByRole("button", { name: /^(Log in|Create account)$/ })).toBeVisible();
    await expect(page.getByText("Selected course:")).toHaveCount(0);
    await expect(page.getByText("How to join").filter({ visible: true })).toHaveCount(1);
  }
});

test("sign-up offers the courses as a list, starting on the one the visitor chose", async ({ page }) => {
  await page.goto("/register");
  const course = page.getByLabel("Course or test series you are interested in");
  await expect(course).toHaveValue("");
  // One by one: a test series that another spec publishes is offered here too.
  for (const name of ["Not sure yet", "PAU CET & BSET Course 2027", "PPMET & Nursing Course 2027"]) await expect(course.getByRole("option", { name })).toHaveCount(1);
  await page.goto(`/register?next=${encodeURIComponent("/student/enrol/ppmet-complete-course-2027")}`);
  await expect(course).toHaveValue("PPMET & Nursing Course 2027");
});
