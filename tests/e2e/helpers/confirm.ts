import { expect, type Page } from "@playwright/test";

/** Answers the site's confirmation dialog (components/ui/confirm-dialog.tsx) by clicking its go-ahead button. */
export async function confirmDialog(page: Page, button: string): Promise<void> {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: button, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
