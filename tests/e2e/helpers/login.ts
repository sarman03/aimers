import { expect, type Page } from "@playwright/test";
import { latestCode } from "./outbox";

/** The password of every seeded account (scripts/e2e-server.ts). */
export const E2E_PASSWORD = "e2e-password-1";

/** How someone whose account was made in the admin panel gets in the first time: sets a password with an emailed code. */
export async function setFirstPassword(page: Page, email: string, next: string): Promise<void> {
  const since = new Date(Date.now() - 1000);
  await page.goto(`/forgot-password?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByLabel("New password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Save password and log in" }).click();
  await expect(page).not.toHaveURL(/\/forgot-password/);
}
