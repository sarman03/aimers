import { expect, type Page } from "@playwright/test";
import { latestEmail } from "./outbox";

/** The password of every seeded account (scripts/e2e-server.ts). */
export const E2E_PASSWORD = "e2e-password-1";

/**
 * How someone whose account was made in the admin panel gets in the first time: the temporary password from their
 * email, then the dashboard's pop-up for their own password (set to E2E_PASSWORD).
 */
export async function firstLogin(page: Page, email: string, next: string): Promise<void> {
  const mail = await latestEmail(page.request, email, new Date(0));
  const temporary = mail.text.match(/Temporary password: (\S+)/)![1];
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(temporary);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Choose your own password" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("New password", { exact: true }).fill(E2E_PASSWORD);
  await dialog.getByLabel("Type it again").fill(E2E_PASSWORD);
  await dialog.getByRole("button", { name: "Save new password" }).click();
  await expect(dialog).toHaveCount(0);
}
