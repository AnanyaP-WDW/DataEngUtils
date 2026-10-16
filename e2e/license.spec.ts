import type { Page } from "@playwright/test";
import { test, expect } from "./test-fixtures";
import { openTool, setInput } from "./helpers";
import { createTestLicenseKey } from "../src/test/license-keys";

const LICENSE_STATE_KEY = "dataengutils:license.json:state";

const UNLICENSED_STATE = {
  copyCount: 0,
  licensed: false,
  licenseKey: null,
  licenseEmail: null,
  licenseType: null,
  nudgeDismissedPermanently: false,
  lastRevocationCheck: null,
};

function seedLicense(page: Page, copyCount: number): Promise<void> {
  return page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [
      LICENSE_STATE_KEY,
      JSON.stringify({ ...UNLICENSED_STATE, copyCount }),
    ],
  );
}

/** Capture clipboard writes in-page so the watermark is observable in any browser. */
function stubClipboard(page: Page): Promise<void> {
  return page.addInitScript(() => {
    const copied: string[] = [];
    (window as unknown as { __copied: string[] }).__copied = copied;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          copied.push(text);
        },
        readText: async () => "",
      },
    });
  });
}

async function lastCopy(page: Page): Promise<string> {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __copied?: string[] }).__copied?.length ?? 0,
      ),
    )
    .toBeGreaterThan(0);
  return page.evaluate(
    () =>
      (window as unknown as { __copied: string[] }).__copied.at(-1) ?? "",
  );
}

test("locks a Pro tool and opens the licence modal", async ({ page }) => {
  await openTool(page, "JSON → CREATE TABLE");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("demo version");
});

test("free tools work without a licence, pro tools still lock", async ({ page }) => {
  // Newly free tools: no modal, fully usable.
  for (const tool of ["UUID Generator", "Hash Generator", "Text Diff Checker"]) {
    await openTool(page, tool);
    await expect(
      page.getByRole("heading", { level: 2, name: tool }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
  }

  // Still paywalled: the Parquet conversion opens the modal.
  await openTool(page, "CSV → Parquet");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("activates with a signed key and survives a reload", async ({ page }) => {
  await openTool(page, "JSON → CREATE TABLE");
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.getByRole("button", { name: "Manage License" }).click();

  const key = await createTestLicenseKey({ email: "e2e@dataengutils.com" });
  await page.getByPlaceholder("Paste license key...").fill(key);
  await page.getByRole("button", { name: "Activate" }).click();

  await expect(page.getByText("Activated", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.reload();
  await openTool(page, "JSON → CREATE TABLE");
  await expect(page.getByRole("dialog")).toBeHidden();

  await setInput(page, '[{"a":1}]');
  await expect(page.locator(".cm-content").nth(1)).toContainText("CREATE TABLE");
});

test("rejects a tampered licence key", async ({ page }) => {
  await openTool(page, "JSON → CREATE TABLE");
  await page.getByRole("button", { name: "Manage License" }).click();

  await page.getByPlaceholder("Paste license key...").fill("not-a-jwt");
  await page.getByRole("button", { name: "Activate" }).click();

  await expect(page.getByText("Activated", { exact: true })).toBeHidden();
  await expect(page.getByText(/invalid|expired|tampered/i)).toBeVisible();
});

test("does not watermark copies before the threshold", async ({ page }) => {
  await seedLicense(page, 0);
  await stubClipboard(page);
  await openTool(page, "Base64 Encode / Decode");
  await setInput(page, "hello");
  await page.getByRole("button", { name: "Copy Output" }).click();

  expect(await lastCopy(page)).not.toContain("Generated with DataEngUtils");
});

test("watermarks copies once the threshold is reached", async ({ page }) => {
  await seedLicense(page, 29);
  await stubClipboard(page);
  await openTool(page, "Base64 Encode / Decode");
  await setInput(page, "hello");
  await page.getByRole("button", { name: "Copy Output" }).click();

  expect(await lastCopy(page)).toContain("Generated with DataEngUtils");
});
