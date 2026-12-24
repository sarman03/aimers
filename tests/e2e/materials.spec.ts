import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts. materials-student@example.com is enrolled (scripts/e2e-server.ts) in the
// University Entrance Foundation course's first batch; materials-outsider@example.com has no enrolment.

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const TITLE = `Soil chemistry notes ${stamp}`;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
let admin: Page;
let downloadPath = "";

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
  admin = await login(browser, "materials-admin@example.com", "/admin/materials/new");
});
test.afterAll(async () => {
  await admin?.close();
});

test("admin uploads a PDF for the batch; a fake PDF is refused", async () => {
  const page = admin;
  await expect(page.getByRole("heading", { level: 1, name: "Upload material", exact: true })).toBeVisible();
  const file = page.getByLabel("File", { exact: true });

  // A type that isn't allowed: a toast and the field both list what is.
  await file.setInputFiles({ name: "app.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
  await expect(page.getByRole("listitem").filter({ hasText: /can't be uploaded here\. Allowed for study material: PDF, Word, PowerPoint/ })).toBeVisible();
  // On a slow connection the bar moves, and Cancel stops the upload.
  const net = await page.context().newCDPSession(page);
  const speed = (bytesPerSec: number) => net.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: bytesPerSec });
  await net.send("Network.enable");
  await speed(400_000);
  await file.setInputFiles({ name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(4_000_000, 65) });
  const bar = page.getByRole("progressbar", { name: "Uploading big.pdf" });
  await expect.poll(async () => Number(await bar.getAttribute("aria-valuenow"))).toBeGreaterThan(5);
  await expect(page.getByText(/MB of 3\.8 MB, less than a minute left/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(bar).toHaveCount(0);
  await speed(-1);

  await file.setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ this is not a pdf") });
  await expect(page.getByText("Uploaded fake.pdf")).toBeVisible();
  await page.getByLabel("Title").fill(TITLE);
  await page.getByLabel("Subject", { exact: true }).selectOption({ index: 1 });
  const batches = page.getByRole("group", { name: "Batches" }).getByRole("checkbox", { name: /University Entrance/ });
  for (const box of await batches.all()) await box.check();
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: /renamed from another type\. Allowed for study material/ })).toBeVisible();

  await file.setInputFiles({ name: "soil.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByText("Uploaded soil.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Save material" }).click();
  await expect(page).toHaveURL(/\/admin\/materials(\?done=uploaded)?$/);
  await expect(page.getByRole("link", { name: TITLE, exact: true })).toBeVisible();
});

test("the enrolled student sees it and downloads through a short-lived link", async ({ browser }) => {
  const page = await login(browser, "materials-student@example.com", "/student/materials");
  await expect(page.getByRole("heading", { level: 1, name: "Study material", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
  expect(await page.content()).not.toMatch(/materials\/\d{4}\//);

  downloadPath = (await page.getByRole("link", { name: `Download ${TITLE}` }).getAttribute("href"))!;
  expect(downloadPath).toMatch(/^\/api\/materials\/[a-f0-9]{24}\/download$/);
  const res = await page.request.get(downloadPath, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  const signed = res.headers()["location"];
  expect(signed).toMatch(/\/api\/storage\/local\?key=materials%2F\d{4}%2F.+&exp=\d+&name=.+&sig=/);
  const file = await page.request.get(signed);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  expect(file.headers()["content-disposition"]).toBe(`inline; filename="${TITLE}.pdf"`);
  expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");
  // A tampered link is refused.
  expect((await page.request.get(signed.replace(/sig=[^&]+/, "sig=bad"))).status()).toBe(403);
  await page.close();
});

test("a student without the batch can't see or download it", async ({ browser }) => {
  const page = await login(browser, "materials-outsider@example.com", "/student/materials");
  await expect(page.getByRole("heading", { level: 1, name: "Study material", exact: true })).toBeVisible();
  await expect(page.getByText("Enrol in a course to get its notes and papers.")).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE })).toHaveCount(0);
  const res = await page.request.get(downloadPath, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toMatch(/\/student\/materials\?notice=forbidden$/);
  await page.goto("/student/materials?notice=forbidden");
  await expect(page.getByText(/is for a batch you're not enrolled in/)).toBeVisible();
  await page.close();
});

test("signed-out visitors are sent to log in", async ({ request }) => {
  const res = await request.get(downloadPath, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toContain("/login?next=");
});
