import { licensedTest as test, expect } from "./test-fixtures";
import { openTool, setInput } from "./helpers";

test("SQL Formatter formats and honours keyword case", async ({ page }) => {
  await openTool(page, "SQL Formatter");
  await setInput(page, "select * from orders where status='pending'");
  await expect(page.locator(".cm-content").nth(1)).toContainText("SELECT");

  await page.getByLabel("Keywords").selectOption({ label: "lowercase" });
  await expect(page.locator(".cm-content").nth(1)).toContainText("select");
});

test("JSON Format / Validate pretty-prints, minifies, and reports errors", async ({
  page,
}) => {
  await openTool(page, "JSON Format / Validate");
  await setInput(page, '{"a":1}');
  await expect(page.locator(".cm-content").nth(1)).toContainText('"a": 1');

  await page.getByLabel("Minify").check();
  await expect(page.locator(".cm-content").nth(1)).toContainText('{"a":1}');

  await page.getByLabel("Minify").uncheck();
  await setInput(page, "{not json}");
  await expect(page.getByRole("alert")).toBeVisible();
});

test("YAML ↔ JSON converts both directions", async ({ page }) => {
  await openTool(page, "YAML ↔ JSON");
  await setInput(page, "a: 1");
  await expect(page.locator(".cm-content").nth(1)).toContainText('"a": 1');

  await page.getByLabel("Direction").selectOption({ label: "JSON → YAML" });
  await setInput(page, '{"a":1}');
  await expect(page.locator(".cm-content").nth(1)).toContainText("a: 1");
});

test("CSV → CREATE TABLE infers columns", async ({ page }) => {
  await openTool(page, "CSV → CREATE TABLE");
  await setInput(page, "a,b\n1,x");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("CREATE TABLE");
  await expect(output).toContainText('"a" INTEGER');
  await expect(output).toContainText('"b" TEXT');
});

test("dbt YAML Validator accepts a valid schema", async ({ page }) => {
  await openTool(page, "dbt YAML Validator");
  await setInput(page, "version: 2\nmodels:\n  - name: orders\n    columns:\n      - name: id");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText("Valid dbt schema YAML");
  await expect(output).toContainText("orders");
});

test("JSON Schema Validator validates data against a schema", async ({
  page,
}) => {
  await openTool(page, "JSON Schema Validator");
  await setInput(
    page,
    '{"type":"object","required":["name"]}\n---\n{"name":"test"}',
  );
  await expect(page.locator(".cm-content").nth(1)).toContainText("Valid");
});
