import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode, latestEmail } from "./helpers/outbox";

test.describe.configure({ mode: "serial" });

const unique = (p: string, project: string) => `${p}-${project}-${Date.now()}@example.com`.toLowerCase();

async function login(page: Page, email: string, next?: string) {
  const since = new Date(Date.now() - 1000);
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
}

async function fillRegistration(page: Page, email: string, dob: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Asha Rani");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Date of birth").fill(dob);
  await page.getByLabel("City").fill("Ludhiana");
  await page.getByLabel("Current qualification").selectOption("12th pass");
  await page.getByLabel("Target exam").selectOption({ label: "PAU CET & BSET" });
  await page.getByLabel(/I agree to the Terms/).check();
}

test("an adult registers with an email code and lands on the student dashboard", async ({ page }, info) => {
  const email = unique("adult", info.project.name);
  const since = new Date(Date.now() - 1000);
  await fillRegistration(page, email, "2004-04-04");
  await expect(page.getByLabel("Parent or guardian's name")).toHaveCount(0);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Asha");

  // A student cannot open the admin area
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/student$/);

  // Sign out, then the dashboard needs login again
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/student");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent$/);

  // The password from sign-up works. The first code was sent under a minute ago, so no second one goes out yet.
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
});

test("a minor needs guardian details and the guardian can confirm by email", async ({ page }, info) => {
  const email = unique("minor", info.project.name);
  const guardian = unique("guardian", info.project.name);
  const since = new Date(Date.now() - 1000);
  await fillRegistration(page, email, "2011-02-02");
  await page.getByLabel("Parent or guardian's name").fill("Sunita Rani");
  await page.getByLabel("Parent or guardian's email").fill(guardian);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByText("Waiting for your parent or guardian's confirmation")).toBeVisible();

  const mail = await latestEmail(page.request, guardian, since);
  const link = mail.text.match(/https?:\/\/\S+\/guardian-consent\/\S+/)![0];
  await page.goto(new URL(link).pathname);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirm your child's account");
  await page.getByRole("button", { name: "I give my consent" }).click();
  // getByText, not getByRole("status"): the dev server's own indicator also uses role="status"
  await expect(page.getByText("Thank you. Your consent has been recorded.")).toBeVisible();

  // The link works once only
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This link is no longer valid");

  await page.goto("/student");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Asha");
  await expect(page.getByText("Waiting for your parent or guardian's confirmation")).toHaveCount(0);
});

test("a wrong code shows a helpful error", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "teacher2@ is shared; the 60-second resend gap applies per email");
  const since = new Date(Date.now() - 1000);
  await page.goto("/login");
  await page.getByLabel("Email address").fill("teacher2@example.com");
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const real = await latestCode(page.request, "teacher2@example.com", since);
  await page.getByLabel("6-digit code").fill(real === "123456" ? "654321" : "123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  // Filter by text: Next's route announcer is also role="alert"
  await expect(page.getByRole("alert").filter({ hasText: "That code" })).toHaveText("That code is not correct. Check the latest email and try again.");
});

test("admins and teachers land on their own dashboards and next= is honoured", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough: shared seeded accounts are throttled per email");
  await login(page, "admin@example.com", "/admin");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Aimers");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);

  await login(page, "teacher@example.com");
  await expect(page).toHaveURL(/\/teacher$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Test");
});

test("signed-out visitors are sent to login with next", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Login");
});

test("a wrong password never reaches the code step", async ({ page }, info) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(unique("nobody", info.project.name));
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "password is not correct" })).toBeVisible();
  await expect(page.getByLabel("6-digit code")).toHaveCount(0);
});

test("an account without a password sets one by email and is logged in", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one shared account");
  const email = "no-password@example.com";
  await page.goto("/login?next=%2Fteacher%2Fclasses");
  await page.getByRole("link", { name: "Forgot your password, or never set one?" }).click();
  await expect(page).toHaveURL(/\/forgot-password\?next=%2Fteacher%2Fclasses$/);
  const since = new Date(Date.now() - 1000);
  await page.locator("form:visible").getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByLabel("New password", { exact: true }).fill("brand-new-pass");
  await page.getByRole("button", { name: "Save password and log in" }).click();
  await expect(page).toHaveURL(/\/teacher\/classes$/);
});

test("a code can't be requested by going around the login form", async ({ request }) => {
  for (const path of ["email-otp/send-verification-otp", "sign-in/email-otp", "email-otp/request-password-reset", "sign-in/email"]) {
    const res = await request.post(`/api/auth/${path}`, { data: { email: "admin@example.com", type: "sign-in" } });
    expect(res.status(), path).toBe(404);
  }
  expect((await request.get("/api/auth/ok")).status()).toBe(200);
});
