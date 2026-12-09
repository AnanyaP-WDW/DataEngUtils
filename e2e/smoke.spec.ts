import { test, expect } from "./test-fixtures";

test("loads the app shell without external requests and shows AGPL source link", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "DataEngUtils" }),
  ).toBeVisible();
  await expect(
    page.getByText("Your files never leave your device"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "dataengutils.com", exact: true }),
  ).toHaveAttribute("href", "https://dataengutils.com/");
  await expect(
    page.getByRole("link", { name: "dataengutils.com ↗" }),
  ).toHaveAttribute("href", "https://dataengutils.com/");
  await expect(
    page.getByRole("link", { name: "Source (AGPL-3.0)" }),
  ).toHaveAttribute("href", "https://github.com/AnanyaP-WDW/DataEngUtils");
  await expect(
    page.getByRole("link", { name: "Commercial License" }),
  ).toHaveAttribute(
    "href",
    "https://github.com/AnanyaP-WDW/DataEngUtils/blob/main/COMMERCIAL.md",
  );
  await expect(
    page.getByRole("link", { name: "Consulting" }),
  ).toHaveAttribute(
    "href",
    "https://ananyapathak.xyz/consulting?ref=dataengutils",
  );
});

test("shows the build version and AGPL license in settings without license gating", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open settings" }).click();
  await expect(page.getByText(/^DataEngUtils v\d+\.\d+\.\d+/)).toBeVisible();
  await expect(page.getByRole("link", { name: "GNU AGPL-3.0" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Website ↗" })).toHaveAttribute(
    "href",
    "https://dataengutils.com/",
  );
  await expect(page.getByPlaceholder("Paste license key...")).toHaveCount(0);
});

test("runs tools end to end in the browser with all tools unlocked", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "JSON Format / Validate" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "JSON Format / Validate" }),
  ).toBeVisible();
  await expect(page.locator(".cm-content").nth(1)).toContainText("orders");

  // Formerly gated tools open directly with no modal.
  await page.getByRole("button", { name: "JSON → CREATE TABLE" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "JSON → CREATE TABLE" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
