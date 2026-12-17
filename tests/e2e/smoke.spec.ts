import { expect, test } from "@playwright/test";
import { SMOKE_ROUTES } from "./routes";

for (const route of SMOKE_ROUTES) {
  test(`${route.path} renders with its heading`, async ({ page }) => {
    const res = await page.goto(route.path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(route.heading);
  });
}

test("unknown pages return 404", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/page not found/i);
});

test("pages carry security headers", async ({ page }) => {
  const res = await page.goto("/");
  const h = res!.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("browser error reports are accepted only from the site itself", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  await page.goto("/");
  const status = await page.evaluate(async () => {
    const r = await fetch("/api/client-errors", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "e2e test error", url: "/" }) });
    return r.status;
  });
  expect(status).toBe(204);
  const cross = await request.post("/api/client-errors", { headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" }, data: { message: "x" } });
  expect(cross.status()).toBe(403);
});
