import { licensedTest as test, expect } from "./test-fixtures";
import { openTool, setEditor, setInput } from "./helpers";

test("Cron Expression Parser describes and schedules an expression", async ({
  page,
}) => {
  await openTool(page, "Cron Expression Parser");
  await setInput(page, "* * * * *");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Every minute");
  await expect(output).toContainText("Next 10 runs");
});

test("JWT Debugger decodes a token and flags a bad one", async ({ page }) => {
  await openTool(page, "JWT Debugger");
  await expect(page.locator(".cm-content").nth(1)).toContainText("HS256");

  await setInput(page, "abc");
  await expect(page.getByRole("alert")).toBeVisible();
});

test("Connection String Parser splits fields and masks the password", async ({
  page,
}) => {
  await openTool(page, "Connection String Parser");
  await setInput(page, "postgresql://u:p@h:5432/d");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Dialect: postgresql");
  await expect(output).toContainText("Host: h");
  await expect(output).toContainText("Database: d");
  await expect(output).toContainText("Password: •");

  await page.getByLabel("Reveal password", { exact: true }).check();
  await expect(output).toContainText("Password: p");
});

test("Regex Tester finds matches and replaces", async ({ page }) => {
  await openTool(page, "Regex Tester");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Matches:");

  await page.getByLabel("Replace", { exact: true }).check();
  await expect(output).toContainText("Replace result:");
});

test("Text Diff Checker shows added and removed lines", async ({ page }) => {
  await openTool(page, "Text Diff Checker");
  await setEditor(page, "a", 0);
  await setEditor(page, "b", 1);
  const output = page.locator(".cm-content").nth(2);
  await expect(output).toContainText("- a");
  await expect(output).toContainText("+ b");
});

test("JSONL Inspector summarises lines and flags invalid records", async ({
  page,
}) => {
  await openTool(page, "JSONL Inspector");
  await setInput(page, '{"a":1}\n{"a":2,}');
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Total lines: 2");
  await expect(output).toContainText("Valid records: 1");
  await expect(output).toContainText("Invalid records: 1");
});

test("Avro Schema Validator accepts a valid record schema", async ({ page }) => {
  await openTool(page, "Avro Schema Validator");
  await setInput(
    page,
    '{"type":"record","name":"User","fields":[{"name":"id","type":"int"}]}',
  );
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Valid Avro schema");
  await expect(output).toContainText("User");
});

test("Data Type Inspector detects a UUID", async ({ page }) => {
  await openTool(page, "Data Type Inspector");
  await setInput(page, "550e8400-e29b-41d4-a716-446655440000");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("UUID");
  await expect(output).toContainText("high confidence");
});

test("SQL Query Explainer lists tables and columns", async ({ page }) => {
  await openTool(page, "SQL Query Explainer");
  await setInput(page, "SELECT id FROM users");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Tables (1):");
  await expect(output).toContainText("users");
});
