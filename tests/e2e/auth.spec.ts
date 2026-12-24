import { expect, test, type Page } from "@playwright/test";
import { openAccountMenu, signOutFromMenu } from "./helpers/account";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode } from "./helpers/outbox";

test.describe.configure({ mode: "serial" });

const unique = (p: string, project: string) => `${p}-${project}-${Date.now()}@example.com`.toLowerCase();

async function login(page: Page, email: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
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
  await page.getByLabel("Stream").selectOption("Medical");
  await page.getByLabel("Target exam").selectOption({ label: "PAU CET & BSET" });
  await page.getByLabel(/I agree to the Terms/).check();
}

test("an adult registers with an email code and lands on the student dashboard", async ({ page }, info) => {
  const email = unique("adult", info.project.name);
  const since = new Date(Date.now() - 1000);
  await fillRegistration(page, email, "2004-04-04");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Asha");

  // A student cannot open the admin area
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/student$/);

  // On the public website they still show as signed in, with a menu back to the dashboard.
  await page.goto("/courses");
  // Phones: the account sits at the foot of the slide-in menu.
  if (info.project.name === "desktop") await openAccountMenu(page, /^Account menu for Asha/);
  else await page.getByRole("button", { name: "Open menu" }).click();
  const dashboard = page.getByRole(info.project.name === "desktop" ? "menuitem" : "link", { name: "My dashboard" });
  await dashboard.click();
  await expect(page).toHaveURL(/\/student$/);

  // Sign out, then the dashboard needs login again
  await signOutFromMenu(page);
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/student");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent$/);

  // From now on the sign-up password alone logs in: no code is sent.
  const lastSent = async () => (await (await page.request.get(`/api/dev/outbox?to=${encodeURIComponent(email)}`)).json()).sentAt;
  const before = await lastSent();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/student$/);
  expect(await lastSent()).toBe(before);
});

test("a mistake at sign-up keeps everything else that was typed", async ({ page }) => {
  await fillRegistration(page, "mistake@example.com", "2004-04-04");
  await page.getByLabel("Mobile number").fill("12345");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter a valid 10-digit Indian mobile number")).toBeVisible();
  await expect(page.getByLabel("Mobile number")).toBeFocused();
  await expect(page.getByLabel("Mobile number")).toHaveValue("12345");
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rani");
  await expect(page.getByLabel("Stream")).toHaveValue("Medical");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue(E2E_PASSWORD);
  await expect(page.getByLabel(/I agree to the Terms/)).toBeChecked();
});

test("someone under 16 cannot register", async ({ page }, info) => {
  await fillRegistration(page, unique("young", info.project.name), `${new Date().getFullYear() - 14}-06-01`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("You must be at least 16 to join Aimers")).toBeVisible();
  await expect(page.getByLabel("6-digit code")).toHaveCount(0);
});

test("a student under 18 registers like anyone else", async ({ page }, info) => {
  const email = unique("minor", info.project.name);
  const since = new Date(Date.now() - 1000);
  await fillRegistration(page, email, "2010-02-02");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Asha");
});

test("signing up with an email that already has an account says so in a toast and offers login", async ({ page }) => {
  await fillRegistration(page, "Teacher@example.com", "2004-04-04");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status").getByText("An account already exists with this email. Please log in instead.")).toBeVisible();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.locator("form").getByRole("link", { name: "Log in" })).toBeVisible();
});

test("a wrong sign-up code shows a helpful error", async ({ page }, info) => {
  await fillRegistration(page, unique("wrongcode", info.project.name), "2004-04-04");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  // Filter by text: Next's route announcer is also role="alert"
  await expect(page.getByRole("alert").filter({ hasText: "That code" })).toHaveText("That code is not correct. Check the latest email and try again.");
});

test("admins and teachers land on their own dashboards and next= is honoured", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough: shared seeded accounts are throttled per email");
  await login(page, "admin@example.com", "/admin");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Aimers");
  await signOutFromMenu(page);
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

test("a wrong password is refused", async ({ page }, info) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(unique("nobody", info.project.name));
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "password is not correct" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("a forgotten password is replaced with an emailed code, and the person is logged in", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one shared account");
  const email = "no-password@example.com";
  await page.goto("/login?next=%2Fteacher%2Fclasses");
  await page.getByRole("link", { name: "Forgot password?" }).click();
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
