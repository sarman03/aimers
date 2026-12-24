import { expect, test } from "@playwright/test";

// Reads the starting videos (lib/seed/free-videos.ts). YouTube itself is replaced, so no test depends on it.
const SHOTS = process.env.VIDEO_SHOTS; // a folder to save pictures in, when checking the design; uses the real YouTube

test.beforeEach(async ({ page }) => {
  if (!SHOTS) await page.route(/ytimg\.com|youtube-nocookie\.com/, (r) => r.fulfill({ contentType: "text/html", body: "stand-in" }));
});

test("free videos are grouped, and play on the page", async ({ page }) => {
  await page.goto("/free-resources");
  for (const name of ["How to prepare", "Counselling and ranks", "Papers and exam pattern", "Life at PAU"]) await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0); // nothing from the player until it is asked for
  await page.getByRole("link", { name: /^Play video: PPMET 2027: complete preparation guide/ }).click();
  const player = page.getByRole("dialog", { name: "PPMET 2027: complete preparation guide" });
  await expect(player.locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/OP5XAqariiw\?autoplay=1/);
  await expect(player.getByRole("link", { name: /Watch on YouTube/ })).toHaveAttribute("href", "https://www.youtube.com/watch?v=OP5XAqariiw");
  await player.getByRole("button", { name: "Close video" }).click();
  await expect(page.locator("iframe")).toHaveCount(0); // closing stops the sound
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the homepage shows four videos and each exam page its own", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Free guidance videos" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Play video/ })).toHaveCount(4);
  await page.goto("/exams/ppmet");
  await expect(page.getByRole("heading", { level: 2, name: "Free videos for PPMET & Nursing" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Play video/ })).toHaveCount(1);
});

test("the header fits on a small laptop", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop menu only");
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto("/free-resources");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const nav = (await page.getByRole("navigation", { name: "Main" }).boundingBox())!;
  const register = (await page.getByRole("banner").getByRole("link", { name: /register now/i }).boundingBox())!;
  const login = (await page.getByRole("banner").getByRole("link", { name: "Login", exact: true }).boundingBox())!;
  expect(nav.x + nav.width).toBeLessThanOrEqual(login.x);
  expect(register.x + register.width).toBeLessThanOrEqual(1024);
});

test("pictures for checking the design", async ({ page }, info) => {
  test.skip(!SHOTS, "only when VIDEO_SHOTS is set");
  const shot = (n: string) => page.screenshot({ path: `${SHOTS}/v-${info.project.name}-${n}.png` });
  await page.goto("/");
  await page.getByRole("heading", { level: 2, name: "Free guidance videos" }).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 110));
  await page.waitForTimeout(2500); await shot("home");
  await page.goto("/free-resources");
  await page.waitForTimeout(1500); await shot("free-top");
  await page.getByRole("heading", { level: 2, name: "How to prepare" }).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 110));
  await page.waitForTimeout(2500); await shot("free");
  await page.getByRole("link", { name: /^Play video: PPMET/ }).click();
  await page.waitForTimeout(4000); await shot("player");
});
