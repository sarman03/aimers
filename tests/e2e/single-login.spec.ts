import { expect, test, type Page } from "@playwright/test";
import { signOutFromMenu } from "./helpers/account";
import { E2E_PASSWORD } from "./helpers/login";
import { latestCode } from "./helpers/outbox";

const STUDENT = "one-device@example.com";

async function submitLogin(page: Page, email: string, next = "/student") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test("a student can use one device at a time, with a way out when the first is lost", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "one shared account");
  test.setTimeout(120_000);
  const phone = await (await browser.newContext()).newPage();
  const laptop = await (await browser.newContext()).newPage();
  const refused = (p: Page) => p.getByRole("alert").filter({ hasText: "already logged in on another device" });

  await submitLogin(phone, STUDENT);
  await expect(phone).toHaveURL(/\/student$/);
  await submitLogin(laptop, STUDENT);
  await expect(refused(laptop)).toBeVisible();
  await phone.reload();
  await expect(phone).toHaveURL(/\/student$/);

  // Logging out on the first device lets the second in.
  await signOutFromMenu(phone);
  await expect(phone).toHaveURL(/\/$/);
  await submitLogin(laptop, STUDENT);
  await expect(laptop).toHaveURL(/\/student$/);

  // The laptop is out of reach: an emailed code logs it out.
  await submitLogin(phone, STUDENT);
  await expect(refused(phone)).toBeVisible();
  const since = new Date(Date.now() - 1000);
  await phone.getByRole("button", { name: "Email me a code" }).click();
  await phone.getByLabel("6-digit code").fill(await latestCode(phone.request, STUDENT, since));
  await phone.getByRole("button", { name: "Verify and continue" }).click();
  await expect(phone).toHaveURL(/\/student$/);
  await laptop.goto("/student");
  await expect(laptop).toHaveURL(/\/login\?next=%2Fstudent$/);

  // Or an admin does it from the student's page.
  const admin = await (await browser.newContext()).newPage();
  await submitLogin(admin, "one-device-admin@example.com", "/admin/students?q=one-device%40");
  await admin.getByRole("link", { name: "Omkar Student" }).first().click();
  await admin.getByRole("button", { name: "Log out device" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Log out device" }).click();
  await expect(admin.getByText("Not logged in")).toBeVisible();
  await submitLogin(laptop, STUDENT);
  await expect(laptop).toHaveURL(/\/student$/);
});
