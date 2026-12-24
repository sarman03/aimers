import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// Desktop only: shared seeded accounts. lectures-student@example.com is enrolled (scripts/e2e-server.ts) in the
// University Entrance Foundation course's first batch; lectures-outsider@example.com has no enrolment.
// The fixture is a 3-second WebM, because Playwright's Chromium can't play H.264 MP4.

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const TITLE = `Soil formation ${stamp}`;
const VIDEO = readFileSync(path.join(__dirname, "fixtures", "lecture.webm"));
let admin: Page;
let lecturePath = "";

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
  admin = await login(browser, "lectures-admin@example.com", "/admin/lectures/new");
});
test.afterAll(async () => {
  await admin?.close();
});

test("admin uploads a lecture video for the batch; other files are refused", async () => {
  test.setTimeout(90_000);
  const page = admin;
  await expect(page.getByRole("heading", { level: 1, name: "Upload lecture", exact: true })).toBeVisible();
  const file = page.getByLabel("Video file");
  await file.setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByRole("listitem").filter({ hasText: "Allowed for lectures: MP4, MOV or WebM, up to 2 GB." })).toBeVisible();
  await file.setInputFiles({ name: "class.mkv", mimeType: "video/x-matroska", buffer: Buffer.from("x") });
  await expect(page.getByRole("listitem").filter({ hasText: /Remux Recordings.*Allowed for lectures/ })).toBeVisible();

  // On a slow connection the bar moves, and Cancel stops the upload.
  const net = await page.context().newCDPSession(page);
  const speed = (bytesPerSec: number) => net.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: bytesPerSec });
  await net.send("Network.enable");
  await speed(400_000);
  await file.setInputFiles({ name: "big.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(4_000_000, 65) });
  const bar = page.getByRole("progressbar", { name: "Uploading big.mp4" });
  await expect.poll(async () => Number(await bar.getAttribute("aria-valuenow"))).toBeGreaterThan(5);
  await expect(page.getByText(/MB of 3\.8 MB, less than a minute left/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(bar).toHaveCount(0);
  await speed(-1);

  await file.setInputFiles({ name: "soil.webm", mimeType: "video/webm", buffer: VIDEO });
  await expect(page.getByText(/^Uploaded soil\.webm/)).toBeVisible();
  await page.getByLabel("Title").fill(TITLE);
  await page.getByLabel("Subject", { exact: true }).selectOption({ index: 1 });
  const batches = page.getByRole("group", { name: "Batches" }).getByRole("checkbox", { name: /University Entrance/ });
  for (const box of await batches.all()) await box.check();
  await page.getByRole("button", { name: "Save lecture" }).click();
  await expect(page).toHaveURL(/\/admin\/lectures(\?done=lecture_saved)?$/);
  await expect(page.getByText("Lecture saved.")).toBeVisible();
  await expect(page.getByRole("link", { name: TITLE, exact: true })).toBeVisible();
});

test("the enrolled student finds it, plays it and their place is saved", async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await login(browser, "lectures-student@example.com", "/student/lectures");
  await expect(page.getByRole("heading", { level: 1, name: "Recorded lectures", exact: true })).toBeVisible();
  await page.getByRole("link", { name: TITLE }).click();
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  lecturePath = new URL(page.url()).pathname;
  expect(await page.content()).not.toMatch(/lectures\/\d{4}\//); // the storage key never reaches the page

  const video = page.locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  expect(await video.evaluate((v: HTMLVideoElement) => Math.round(v.duration))).toBe(3);
  await page.getByRole("button", { name: "1.5×" }).click();
  expect(await video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(1.5);
  // Watch to the end (muted autoplay is allowed); the end saves progress as watched.
  await video.evaluate((v: HTMLVideoElement) => { v.muted = true; return v.play(); });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.ended), { timeout: 15_000 }).toBe(true);
  // Progress is saved in the background, so reload until the list shows it.
  await expect(async () => {
    await page.goto("/student/lectures");
    await expect(page.getByRole("listitem").filter({ hasText: TITLE }).getByText("Watched")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });

  const id = lecturePath.split("/").pop();
  const play = await page.request.get(`/api/lectures/${id}/play`);
  expect(play.status()).toBe(200);
  const { url } = await play.json();
  expect(url).toMatch(/\/api\/storage\/local\?key=lectures%2F\d{4}%2F.+\.webm&exp=\d+/);
  await page.close();
});

test("a student without the batch can't see or play it", async ({ browser }) => {
  const page = await login(browser, "lectures-outsider@example.com", "/student/lectures");
  await expect(page.getByRole("heading", { level: 1, name: "Recorded lectures", exact: true })).toBeVisible();
  await expect(page.getByText(TITLE)).toHaveCount(0);
  const id = lecturePath.split("/").pop();
  expect((await page.request.get(`/api/lectures/${id}/play`)).status()).toBe(403);
  await page.goto(lecturePath);
  await expect(page).toHaveURL(/\/student\/lectures\?notice=forbidden$/);
  await expect(page.getByText(/That lecture is for a batch you're not enrolled in/)).toBeVisible();
  await page.close();
});
