import { expect, type Page } from "@playwright/test";

/** Opens the account menu in the top bar. Retried: a click before the page's script has loaded does nothing. */
export async function openAccountMenu(page: Page, name: RegExp | string = /^Account menu for/): Promise<void> {
  const button = page.getByRole("button", { name }).filter({ visible: true }).first();
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(page.getByRole("menu", { name: "Account" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

/** Signs out from a dashboard through the account menu in the top bar. */
export async function signOutFromMenu(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
}
