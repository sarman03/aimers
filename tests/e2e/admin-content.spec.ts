import path from "node:path";
import { confirmDialog } from "./helpers/confirm";
import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";

// See admin-catalogue.spec.ts: role queries with exact names, and wait for each page's h1, because Next keeps
// hidden copies of visited pages in the DOM. Other specs share this database and run alongside: the headline keeps
// "Aim higher" (smoke.spec), the WhatsApp number stays 98765 43210 (layout.spec), and the announcement uses
// stamped text so no other spec's link query can match it.

test.describe.configure({ mode: "serial" });

const ADMIN = "content-admin@example.com";
const stamp = Date.now().toString(36);
let page: Page;

const heading = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const textbox = (name: string) => page.getByRole("textbox", { name, exact: true });

test.beforeAll(async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: one shared admin account");
  page = await browser.newPage();
  await page.goto("/login?next=%2Fadmin");
  await page.getByLabel("Email address").fill(ADMIN);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test.afterAll(async () => page?.close());

test("edit the homepage banner", async () => {
  // Clicking straight after the login page load also guards against the old page staying on screen (dashboard-shell.tsx).
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Website" }).click();
  await expect(heading("Website")).toBeVisible();
  await page.getByRole("link", { name: "Homepage banner" }).click();
  await expect(heading("Homepage banner")).toBeVisible();
  await textbox("Headline").fill(`Aim higher and crack PAU CET ${stamp}`);
  await textbox("Main button link").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(textbox("Main button link")).toBeFocused();
  await textbox("Main button link").fill("/courses/pau-cet-complete-course-2027"); // home.spec.ts follows it
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Aim higher and crack PAU CET ${stamp}`);
});

test("WhatsApp number is validated and used by the button", async () => {
  await page.goto("/admin/website/sections/whatsapp");
  await expect(heading("WhatsApp")).toBeVisible();
  await textbox("WhatsApp number").fill("12345");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a 10-digit Indian mobile number", { exact: false })).toBeVisible();
  await textbox("WhatsApp number").fill("+91 98765 43210");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();

  await page.goto("/contact");
  await page.getByRole("button", { name: "Chat on WhatsApp" }).click();
  await expect(page.getByRole("menuitem", { name: "New admission" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);
});

test("FAQ appears on the FAQ page and disappears when unpublished", async () => {
  const question = `Is there a demo class ${stamp}?`;
  await page.goto("/admin/website/faqs/new");
  await expect(heading("Add FAQ")).toBeVisible();
  await textbox("Question").fill(question);
  await textbox("Answer").fill("Yes, every Sunday.");
  await page.getByRole("button", { name: "Add FAQ" }).click();
  await expect(page.getByText("Created.")).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByText(question)).toBeVisible();

  await page.goto("/admin/website/faqs");
  await expect(heading("FAQs")).toBeVisible();
  await page.getByRole("link", { name: question }).click();
  await expect(heading("Edit FAQ")).toBeVisible();
  await page.getByRole("checkbox", { name: "Published (visible on the website)" }).uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByText(question)).toHaveCount(0);
});

test("a YouTube video added by an admin shows on its exam page, and the channel gets a Subscribe button", async () => {
  await page.route(/ytimg\.com/, (r) => r.abort());
  await page.goto("/admin/website/free-resources/new");
  await expect(heading("Add free resource")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Group" })).toHaveCount(0); // only videos have one
  await page.getByRole("combobox", { name: "Type" }).selectOption({ label: "Free video" });
  await textbox("Title").fill(`Counselling live ${stamp}`);
  await textbox("Link").fill("https://www.youtube.com/@Aimersbyarmaansood");
  await page.getByRole("combobox", { name: "Group" }).selectOption({ label: "Counselling and ranks" });
  await page.getByRole("combobox", { name: "Exam (optional)" }).selectOption({ label: "PAU CET & BSET" });
  await page.getByRole("spinbutton", { name: "Display order" }).fill("1000");
  await page.getByRole("button", { name: "Add resource" }).click();
  await expect(page.getByText("Paste the link of one YouTube video", { exact: false })).toBeVisible();
  await textbox("Link").fill("https://youtu.be/RLQMKSG253A?si=x");
  await page.getByRole("button", { name: "Add resource" }).click();
  await expect(page.getByText("Created.")).toBeVisible();
  await page.goto("/admin/website/sections/social");
  await page.getByRole("textbox", { name: /YouTube/i }).fill("https://www.youtube.com/@Aimersbyarmaansood");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();

  await page.goto("/free-resources");
  await expect(page.getByRole("link", { name: new RegExp(`^Play video: Counselling live ${stamp}`) })).toBeVisible();
  await expect(page.getByRole("link", { name: /Subscribe on YouTube/ })).toHaveAttribute("href", "https://www.youtube.com/@Aimersbyarmaansood?sub_confirmation=1");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Subscribe on YouTube/ })).toBeVisible();
});

test("a testimonial cannot be published without consent", async () => {
  await page.goto("/admin/website/testimonials/new");
  await expect(heading("Add testimonial")).toBeVisible();
  await textbox("Student name").fill(`Harpreet ${stamp}`);
  await textbox("Exam").fill("PAU CET");
  await page.getByRole("spinbutton", { name: "Year", exact: true }).fill("2026");
  await textbox("Quote").fill("The mock tests made the real exam feel familiar.");
  await page.getByRole("checkbox", { name: "Show on the website" }).check();
  await page.getByRole("button", { name: "Add testimonial" }).click();
  await expect(page.getByText("Record the student's (or guardian's) consent before publishing")).toBeVisible();
  await page.getByRole("checkbox", { name: "Consent to publish is recorded" }).check();
  await page.getByRole("spinbutton", { name: "Rank (optional)", exact: true }).fill("35");
  await page.getByLabel("What they took with Aimers").selectOption("Test series");
  await page.getByRole("button", { name: "Screenshot of the message (optional)" }).setInputFiles(path.join(__dirname, "fixtures/photo.png"));
  await page.getByRole("button", { name: "Add testimonial" }).click();
  await expect(page.getByText("Created.")).toBeVisible();

  // Published with consent: now on the Results page and the homepage, with the original one click away.
  await page.goto("/results");
  const card = page.getByRole("figure").filter({ hasText: `Harpreet ${stamp}` });
  await expect(card).toContainText("The mock tests made the real exam feel familiar.");
  await expect(card).toContainText("35");
  await expect(card).toContainText("Test series");
  await card.getByRole("button", { name: /original message/ }).click();
  await expect(page.getByRole("dialog").getByRole("img")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("figure").filter({ hasText: `Harpreet ${stamp}` })).toBeVisible();
});

test("Save clicked before the page has finished loading still saves", async () => {
  await page.goto("/admin/website/testimonials");
  const edit = await page.getByRole("link", { name: new RegExp(`Harpreet ${stamp}`) }).getAttribute("href");
  // Hold the page's scripts back, so the click lands before the form is ready, as on a slow phone connection.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route("**/_next/static/chunks/**", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(edit!, { waitUntil: "commit" });
  setTimeout(release, 1500); // the click may itself start a page load that needs the scripts
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin\/website\/testimonials(\?done=saved)?$/);
  await page.unroute("**/_next/static/chunks/**");
});

test("a website announcement shows in the notice bar until deleted", async () => {
  const title = `Notice ${stamp}: weekend batch starts soon`;
  const label = `Details ${stamp}`;
  await page.goto("/admin/announcements/new");
  await expect(heading("New announcement")).toBeVisible();
  await textbox("Title").fill(title);
  await textbox("Link text (optional)").fill(label);
  await textbox("Link (optional)").fill("/courses");
  await page.getByRole("checkbox", { name: /Pinned/ }).check();
  await page.getByRole("button", { name: "Create announcement" }).click();
  await expect(page.getByText("Created.")).toBeVisible();

  await page.goto("/about");
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByRole("link", { name: label })).toHaveAttribute("href", "/courses");

  await page.goto("/admin/announcements");
  await expect(heading("Announcements")).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await expect(heading(title)).toBeVisible();
  await page.getByRole("button", { name: "Delete announcement" }).click();
  await confirmDialog(page, "Delete announcement");
  await expect(page.getByText("Deleted.")).toBeVisible();
  await page.goto("/about");
  await expect(page.getByText(title)).toHaveCount(0);
});

test("an enquiry from the contact page can be marked contacted", async () => {
  const name = `Simran ${stamp}`;
  await page.goto("/contact");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("Purpose").selectOption("admission");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Thank you" })).toBeVisible();

  await page.goto("/admin/enquiries");
  await expect(heading("Enquiries")).toBeVisible();
  const card = page.getByRole("article", { name });
  await expect(card).toBeVisible();
  await card.getByRole("combobox", { name: "Status" }).selectOption("contacted");
  await card.getByRole("textbox", { name: "Note (only admins see this)" }).fill("Called back");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("article", { name })).toHaveCount(0);

  await page.getByRole("link", { name: /^Contacted/ }).click();
  await expect(page.getByRole("article", { name })).toBeVisible();
});
