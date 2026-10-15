import { licensedTest as test, expect } from "./test-fixtures";
import { openTool, setInput } from "./helpers";

test("JSON → CREATE TABLE generates DDL", async ({ page }) => {
  await openTool(page, "JSON → CREATE TABLE");
  await setInput(page, '[{"a":1}]');
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("CREATE TABLE");
  await expect(output).toContainText('"a" INTEGER');
});

test("JSON → SQL INSERT generates inserts", async ({ page }) => {
  await openTool(page, "JSON → SQL INSERT");
  await setInput(page, '[{"id":1}]');
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("INSERT INTO");
  await expect(output).toContainText("VALUES (1)");
});

test("Unix Timestamp / Timezone converts epoch to ISO 8601", async ({ page }) => {
  await openTool(page, "Unix Timestamp / Timezone");
  await setInput(page, "0");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Unix seconds: 0");
  await expect(output).toContainText("1970-01-01T00:00:00.000Z");
});

test("Base64 encodes and decodes text", async ({ page }) => {
  await openTool(page, "Base64 Encode / Decode");
  await setInput(page, "hello");
  await expect(page.locator(".cm-content").nth(1)).toContainText("aGVsbG8=");

  await page.getByLabel("Mode").selectOption({ label: "Decode" });
  await setInput(page, "aGVsbG8=");
  await expect(page.locator(".cm-content").nth(1)).toContainText("hello");
});

test("URL Encode / Decode percent-encodes", async ({ page }) => {
  await openTool(page, "URL Encode / Decode");
  await setInput(page, "a b");
  await expect(page.locator(".cm-content").nth(1)).toContainText("a%20b");
});
