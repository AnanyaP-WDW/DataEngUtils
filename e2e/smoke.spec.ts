import { test, expect } from "./test-fixtures";

test("loads the app shell without external requests", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "DataEngUtils" }),
  ).toBeVisible();
  await expect(
    page.getByText("Your files never leave your device"),
  ).toBeVisible();
});

test("shows the build version in settings", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open settings" }).click();
  await expect(page.getByText(/^DataEngUtils v\d+\.\d+\.\d+/)).toBeVisible();
});

test("runs a tool end to end in the browser", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "JSON Format / Validate" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "JSON Format / Validate" }),
  ).toBeVisible();
  await expect(page.locator(".cm-content").nth(1)).toContainText("orders");
});
