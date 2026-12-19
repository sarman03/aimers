import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode } from "./helpers/outbox";

// Desktop only: one seeded admin. Subjects (Physics, Chemistry, Biology…) and exams come from the seed.

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const TEXT = `Which organelle makes ATP? ${stamp}`;
let admin: Page;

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

test.beforeAll(async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: shared accounts");
  admin = await login(browser, "questions-admin@example.com", "/admin/questions/new");
  admin.on("dialog", (d) => d.accept());
});
test.afterAll(async () => {
  await admin?.close();
});

test("admin writes a question; it must have a correct answer", async () => {
  const page = admin;
  await expect(page.getByRole("heading", { level: 1, name: "New question", exact: true })).toBeVisible();
  await page.getByLabel("Question", { exact: true }).fill(TEXT);
  for (const [i, t] of ["Nucleus", "Mitochondria", "Ribosome", "Golgi body"].entries()) await page.getByLabel(`Option ${"ABCD"[i]} text`).fill(t);
  await page.getByLabel("Subject", { exact: true }).selectOption({ label: "Biology" });
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page.getByText("Choose the correct option")).toBeVisible();
  await page.getByLabel("Option B is correct").check();
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page).toHaveURL(/\/admin\/questions\/[a-f0-9]{24}\?done=created$/);
  await expect(page.getByText("Version 1", { exact: true })).toBeVisible();
});

test("editing saves a new version and keeps the old one", async () => {
  const page = admin;
  const form = page.getByRole("region", { name: "Edit" });
  await form.getByLabel("Difficulty").selectOption("hard");
  await form.getByRole("button", { name: "Remove option D" }).click();
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved as version 2.")).toBeVisible();
  await expect(page.getByText("Version 2", { exact: true })).toBeVisible();
  await page.getByText(/^Version 1/).click();
  await expect(page.getByText("Golgi body").last()).toBeVisible();
});

test("CSV import previews row problems and imports the good rows", async () => {
  const page = admin;
  await page.goto("/admin/questions/import");
  await expect(page.getByRole("heading", { level: 1, name: "Import questions", exact: true })).toBeVisible();
  const header = "exam,subject,chapter,topic,difficulty,question,option_a,option_b,option_c,option_d,correct,explanation,marks,negative_marks";
  const csv = [
    header,
    `PAU CET,Physics,Motion,,easy,SI unit of force ${stamp}?,Newton,Joule,Watt,Pascal,A,,4,1`,
    `PAU CET,Chemistry,,,medium,pH of pure water ${stamp}?,5,7,9,14,B,At 25 °C.,4,1`,
    `PAU CET,Astrology,,,easy,Bad row ${stamp},x,y,,,A,,1,0`,
  ].join("\n");
  await page.getByLabel("CSV or Excel file").setInputFiles({ name: "questions.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check file" }).click();
  await expect(page.getByText("1 question is ready")).toBeVisible();
  await expect(page.getByText('Subject "Astrology" doesn\'t exist. Add it under Subjects first.')).toBeVisible();
  await expect(page.getByText('Chapter "Motion" isn\'t in Physics')).toBeVisible(); // not ticked: chapter missing
  await page.getByLabel("Create missing chapters and topics").check();
  await page.getByRole("button", { name: "Check file" }).click();
  await expect(page.getByText("2 questions are ready")).toBeVisible();
  await expect(page.getByText('Creates chapter "Motion"')).toBeVisible();
  await page.getByRole("button", { name: "Import 2 questions" }).click();
  await expect(page.getByText(/Imported 2 questions\. 1 row with problems was skipped\. Created 1 chapter and 0 topics\./)).toBeVisible();
});

test("the list filters and exports what it shows", async () => {
  const page = admin;
  await page.goto(`/admin/questions?q=${stamp}`);
  await expect(page.getByText("3 questions", { exact: true })).toBeVisible();
  await page.getByLabel("Difficulty").selectOption("hard");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByText("1 question", { exact: true })).toBeVisible();
  const href = (await page.getByRole("link", { name: "Export CSV" }).getAttribute("href"))!;
  expect(href).toContain("difficulty=hard");
  const res = await page.request.get(href);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const body = await res.text();
  expect(body).toContain(TEXT);
  expect(body).not.toContain("SI unit of force");
  const xlsx = await page.request.get(href.replace("format=csv", "format=xlsx"));
  expect((await xlsx.body()).subarray(0, 2).toString()).toBe("PK");
});
