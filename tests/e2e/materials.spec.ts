import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts. materials-student@example.com is enrolled (scripts/e2e-server.ts) in the
// University Entrance Foundation course's first batch; materials-outsider@example.com has no enrolment.

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const TITLE = `Soil chemistry notes ${stamp}`;
const PDF = twoPagePdf();
let admin: Page;
let id = "";

/** A small real PDF: two A4 pages, each with a large black square and a line of text. */
function twoPagePdf(): Buffer {
  const draw = (t: string) => `100 500 200 200 re f BT /F1 24 Tf 100 400 Td (${t}) Tj ET`;
  const page = (content: number) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 7 0 R >> >> /Contents ${content} 0 R >>`;
  const stream = (c: string) => `<< /Length ${c.length} >>\nstream\n${c}\nendstream`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>", page(5), page(6),
    stream(draw("Page one")), stream(draw("Page two")), "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 8\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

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
  await expect(page.getByRole("listitem").filter({ hasText: /can't be uploaded here\. Allowed for study material: PDF, JPG, PNG/ })).toBeVisible();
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

test("the enrolled student reads it on the website and can't download it", async ({ browser }) => {
  const page = await login(browser, "materials-student@example.com", "/student/materials");
  await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(page.getByRole("link", { name: /download/i })).toHaveCount(0);
  expect(await page.content()).not.toMatch(/materials\/\d{4}\//);
  const href = (await page.getByRole("link", { name: `Open ${TITLE}` }).getAttribute("href"))!;
  id = /^\/student\/materials\/([a-f0-9]{24})$/.exec(href)![1];
  await page.getByRole("link", { name: `Open ${TITLE}` }).click();

  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  const canvas = page.getByRole("img", { name: "Page 1", exact: true }).locator("canvas");
  await expect(canvas).toBeVisible();
  // The square is drawn, and the watermark marks the blank bottom third of the page.
  const seen = await canvas.evaluate((c: HTMLCanvasElement) => {
    const px = c.getContext("2d")!;
    const [r] = px.getImageData(c.width * 0.33, c.height * 0.29, 1, 1).data;
    const d = px.getImageData(0, Math.floor(c.height * 0.66), c.width, Math.floor(c.height * 0.33)).data;
    let marked = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 245) marked++;
    return { square: r, marked: marked / (d.length / 4) };
  });
  expect(seen.square).toBeLessThan(80);
  expect(seen.marked).toBeGreaterThan(0.005);

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("125%")).toBeVisible();

  // Right-click does nothing, printing leaves the pages out, and the page blurs behind another window.
  const pagesBox = page.getByRole("region", { name: "Pages" });
  expect(await pagesBox.evaluate((el) => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))).toBe(false);
  await page.emulateMedia({ media: "print" });
  await expect(pagesBox).toBeHidden();
  await expect(page.getByText("Study material can’t be printed.")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByText(/Hidden while you/)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/Hidden while you/)).toHaveCount(0);

  // The old download address sends students to the viewer.
  const res = await page.request.get(`/api/materials/${id}/download`, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toMatch(new RegExp(`/student/materials/${id}$`));
  await page.close();
});

test("staff can still download it through a short-lived link", async () => {
  const res = await admin.request.get(`/api/materials/${id}/download`, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  const signed = res.headers()["location"];
  expect(signed).toMatch(/\/api\/storage\/local\?key=materials%2F\d{4}%2F.+&exp=\d+&name=.+&sig=/);
  const file = await admin.request.get(signed);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-disposition"]).toBe(`inline; filename="${TITLE}.pdf"`);
  // A tampered link is refused.
  expect((await admin.request.get(signed.replace(/sig=[^&]+/, "sig=bad"))).status()).toBe(403);
});

test("a student without the batch can't see or open it", async ({ browser }) => {
  const page = await login(browser, "materials-outsider@example.com", "/student/materials");
  await expect(page.getByRole("heading", { level: 1, name: "Study material", exact: true })).toBeVisible();
  await expect(page.getByText("Enrol in a course to get its notes and papers.")).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE })).toHaveCount(0);
  expect((await page.request.get(`/api/materials/${id}/view`)).status()).toBe(403);
  await page.goto(`/student/materials/${id}`);
  await expect(page).toHaveURL(/\/student\/materials\?notice=forbidden$/);
  await expect(page.getByText(/is for a batch you're not enrolled in/)).toBeVisible();
  await page.close();
});

test("signed-out visitors are sent to log in", async ({ request }) => {
  expect((await request.get(`/api/materials/${id}/view`)).status()).toBe(401);
  const res = await request.get(`/api/materials/${id}/download`, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toContain("/login?next=");
});
