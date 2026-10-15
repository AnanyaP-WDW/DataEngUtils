import { readFileSync } from "node:fs";
import path from "node:path";
import { test, expect } from "./test-fixtures";

/** Read the single source of truth so the test can't drift from production. */
function policyFromHeaders(): string {
  const text = readFileSync(path.resolve("public/_headers"), "utf8");
  const line = text
    .split("\n")
    .find((entry) => entry.trim().toLowerCase().startsWith("content-security-policy:"));
  if (!line) throw new Error("no Content-Security-Policy line in public/_headers");
  return line.slice(line.indexOf(":") + 1).trim();
}

const CSP = policyFromHeaders();

// The service worker is unrelated here and its request handling races with
// response-rewriting routes.
test.use({ serviceWorkers: "block" });

// `vite preview` does not apply Cloudflare `_headers`, so inject the same policy
// on every response to prove the app is compatible with it.
test.beforeEach(async ({ context }) => {
  await context.route("**/*", async (route) => {
    try {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "content-security-policy": CSP },
      });
    } catch {
      // A request was aborted mid-flight (navigation/prefetch); nothing to do.
    }
  });
});

test("the production CSP produces zero console violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /content security policy|refused to/i.test(message.text())
    ) {
      violations.push(message.text());
    }
  });
  page.on("pageerror", (error) => violations.push(String(error)));

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "DataEngUtils" }),
  ).toBeVisible();

  // A lazy text tool (chunk + CodeMirror).
  await page.getByRole("button", { name: "JSON Format / Validate" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "JSON Format / Validate" }),
  ).toBeVisible();

  // A wasm file tool: worker + wasm instantiation + a blob download.
  await page.getByRole("button", { name: "Parquet Inspector" }).click();
  await page
    .locator('[data-testid="file-tool-input"]')
    .setInputFiles(path.resolve("e2e/fixtures/parquet/people_snappy.parquet"));
  await expect(page.getByRole("cell", { name: "id", exact: true }).first()).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Convert to CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("people_snappy.csv");

  expect(violations).toEqual([]);
});
