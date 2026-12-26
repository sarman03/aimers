import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { confirmDialog } from "./helpers/confirm";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: one seeded admin. Subjects (Physics, Chemistry, Biology…) and exams come from the seed.

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const TEXT = `Which organelle makes ATP? ${stamp}`;
let admin: Page;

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
  admin = await login(browser, "questions-admin@example.com", "/admin/questions/new");
});
test.afterAll(async () => {
  await admin?.close();
});

test("admin writes a question; it must have a correct answer", async () => {
  const page = admin;
  await expect(page.getByRole("heading", { level: 1, name: "Add questions", exact: true })).toBeVisible();
  await page.getByLabel("Question", { exact: true }).fill(TEXT);
  for (const [i, t] of ["Nucleus", "Mitochondria", "Ribosome", "Golgi body"].entries()) await page.getByLabel(`Option ${"ABCD"[i]} text`).fill(t);
  await page.getByLabel("Subject", { exact: true }).selectOption({ label: "Biology" });
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page.getByText("Choose the correct option")).toBeVisible();
  await page.getByLabel("Option B is correct").check();
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page).toHaveURL(/\/admin\/questions\/[a-f0-9]{24}(\?done=questions_created&n=1)?$/);
  await expect(page.getByText("Question saved.")).toBeVisible();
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

test("a question and its options can have images; other files are refused with the allowed types", async () => {
  const page = admin;
  await page.goto("/admin/questions/new");
  await page.getByLabel("Question", { exact: true }).fill(`Pick the picture ${Date.now()}`);
  await page.getByLabel("Subject", { exact: true }).selectOption({ label: "Biology" });
  const bad = { name: "a.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") };
  await page.locator('input[type="file"]').nth(1).setInputFiles(bad);
  await expect(page.getByRole("listitem").filter({ hasText: "Allowed for images: JPG, PNG or WebP, up to 4 MB." }).last()).toBeVisible();
  // Named like an image but isn't one: the server refuses it.
  await page.locator('input[type="file"]').nth(1).setInputFiles({ ...bad, name: "a.png", mimeType: "image/png" });
  await expect(page.getByRole("listitem").filter({ hasText: "isn't a supported image. Allowed for images" }).last()).toBeVisible();

  const files = await Promise.all((["png", "jpeg", "webp"] as const).map(async (f, i) => ({
    name: `p.${f}`, mimeType: `image/${f}`, buffer: await sharp({ create: { width: 60 + i, height: 40, channels: 3, background: "#0b1f4b" } }).toFormat(f).toBuffer(),
  })));
  const labels = ["Question image", "Option A image", "Option B image"];
  for (const [i, f] of files.entries()) {
    await page.locator('input[type="file"]').nth(i).setInputFiles(f);
    await expect(page.getByAltText(`${labels[i]} (preview)`)).toBeVisible();
  }
  await page.getByLabel("Option A is correct").check();
  await page.getByRole("button", { name: "Save question" }).click();
  await expect(page).toHaveURL(/\/admin\/questions\/[a-f0-9]{24}/);
  await page.reload();
  for (const [i, label] of labels.entries()) {
    const img = page.getByAltText(`${label} (preview)`);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(60 + i);
  }
});

test("CSV import previews row problems and imports the good rows", async () => {
  const page = admin;
  await page.goto("/admin/questions");
  await page.getByRole("link", { name: "Upload from Excel" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Upload questions", exact: true })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Excel template" }).click()]);
  expect(download.suggestedFilename()).toBe("aimers-questions-template.xlsx");
  if (process.env.SHOTS) {
    await download.saveAs(`${process.env.SHOTS}/bank-template.xlsx`);
    await page.screenshot({ path: `${process.env.SHOTS}/bank-upload.png` });
  }
  const header = "exam,subject,chapter,topic,difficulty,question,option_a,option_b,option_c,option_d,correct,explanation,marks,negative_marks";
  const csv = [
    header,
    `PAU CET,Physics,Motion,,easy,SI unit of force ${stamp}?,Newton,Joule,Watt,Pascal,A,,4,1`,
    `PAU CET,Chemistry,,,medium,pH of pure water ${stamp}?,5,7,9,14,B,At 25 °C.,4,1`,
    `PAU CET,Astrology,,,easy,Bad row ${stamp},x,y,,,A,,1,0`,
  ].join("\n");
  await page.getByLabel("Excel or CSV file").setInputFiles({ name: "questions.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check file" }).click();
  await expect(page.getByText("1 question is ready")).toBeVisible();
  await expect(page.getByText('Subject "Astrology" doesn\'t exist. Add it under Subjects first.')).toBeVisible();
  await expect(page.getByText('Chapter "Motion" isn\'t in Physics')).toBeVisible(); // not ticked: chapter missing
  await page.getByLabel("Create missing chapters and topics").check();
  await page.getByRole("button", { name: "Check file" }).click();
  await expect(page.getByText("2 questions are ready")).toBeVisible();
  await expect(page.getByText('Creates chapter "Motion"')).toBeVisible();
  await page.getByRole("button", { name: "Add 2 questions" }).click();
  await expect(page.getByText(/Added 2 questions\. 1 row with problems was skipped\. Created 1 chapter and 0 topics\./)).toBeVisible();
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

test("several questions are added in one go; deleting asks in a dialog first", async () => {
  const page = admin;
  const tag = `bulk${Math.random().toString(36).slice(2, 8)}`;
  await page.goto("/admin/questions/new");
  await expect(page.getByRole("heading", { level: 1, name: "Add questions", exact: true })).toBeVisible();
  await page.getByLabel("Subject", { exact: true }).selectOption({ label: "Biology" });
  await page.getByRole("button", { name: "Add another question" }).click();
  await page.getByRole("button", { name: "Add another question" }).click();
  await expect(page.getByRole("button", { name: "Save 3 questions" })).toBeVisible();

  const card = (n: number) => page.getByRole("region", { name: `Question ${n}`, exact: true });
  for (const n of [1, 2, 3]) {
    await card(n).getByLabel("Question", { exact: true }).fill(`${tag} question ${n}`);
    await card(n).getByLabel("Option A text").fill("Yes");
    await card(n).getByLabel("Option B text").fill("No");
  }
  await card(1).getByLabel("Option A is correct").check();
  await card(3).getByLabel("Option B is correct").check();
  // Question 2 has no correct answer: nothing is saved, and it is named.
  await page.getByRole("button", { name: "Save 3 questions" }).click();
  await expect(page.getByText(/Nothing was saved yet.*Question 2 needs fixing\./)).toBeVisible();
  await expect(card(2).getByText("Choose the correct option")).toBeVisible();
  // Removing it leaves two to save.
  await card(2).getByRole("button", { name: "Remove question 2" }).click();
  await page.getByRole("button", { name: "Save 2 questions" }).click();
  await expect(page).toHaveURL(/\/admin\/questions$/);
  await expect(page.getByText("2 questions saved.")).toBeVisible();

  await page.goto(`/admin/questions?q=${tag}`);
  await expect(page.getByText("2 questions", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: new RegExp(`${tag} question 1`) }).first().click();
  await page.getByRole("button", { name: "Delete question" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Delete this question and its earlier versions for good?" })).toBeVisible();
  // Cancel keeps it.
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Delete question" }).click();
  await confirmDialog(page, "Delete question");
  await expect(page.getByText("Deleted.")).toBeVisible();
});
