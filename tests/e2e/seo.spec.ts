import { expect, test } from "@playwright/test";

test("sitemap lists static pages, courses, categories and faculty", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  for (const path of ["/", "/courses", "/courses/pau-cet-complete-course-2027", "/exams/ppmet", "/faculty/armaan-sood", "/contact"]) {
    expect(xml).toContain(`<loc>http://localhost:3100${path === "/" ? "" : path}</loc>`);
  }
});

test("robots.txt allows crawling, blocks private areas and points to the sitemap", async ({ request }) => {
  const txt = await (await request.get("/robots.txt")).text();
  expect(txt).toContain("Disallow: /student");
  expect(txt).toContain("Disallow: /admin");
  expect(txt).toContain("Sitemap: http://localhost:3100/sitemap.xml");
});

test("course page has canonical and Course JSON-LD", async ({ page }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100/courses/pau-cet-complete-course-2027");
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld!)["@type"]).toBe("Course");
});
