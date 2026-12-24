import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("shows validation errors for an invalid enquiry", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Full name").fill("A");
  await page.getByLabel("Mobile number").fill("12345");
  await page.getByLabel("Message (optional)").fill("Please call after 5 PM");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Enter a valid 10-digit Indian mobile number")).toBeVisible();
  await expect(page.getByText("Please enter your full name")).toBeVisible();
  await expect(page.getByLabel("Message (optional)")).toHaveValue("Please call after 5 PM"); // a mistake does not clear the rest
});

test("submits a valid enquiry", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Full name").fill("Simran Kaur");
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("Purpose").selectOption("course");
  await page.getByLabel("Message (optional)").fill("What are the fees for PAU CET?");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Thank you" })).toBeVisible();
});
