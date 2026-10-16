import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { licensedTest as test, expect } from "./test-fixtures";
import { openTool } from "./helpers";

const TOOLS = [
  "SQL Formatter",
  "JSON Format / Validate",
  "YAML ↔ JSON",
  "JSON → CREATE TABLE",
  "JSON → SQL INSERT",
  "Cron Expression Parser",
  "JWT Debugger",
  "Connection String Parser",
  "Unix Timestamp / Timezone",
  "Regex Tester",
  "UUID Generator",
  "Base64 Encode / Decode",
  "URL Encode / Decode",
  "Text Diff Checker",
  "JSONL Inspector",
  "Parquet Inspector",
  "Parquet Row Group Pruner",
  "Parquet Query",
  "Parquet Schema Evolution",
  "Parquet Data Profiler",
  "Parquet File Repair",
  "Avro File Inspector",
  "CSV → Parquet",
  "Parquet → CSV",
  "Merge CSVs → Parquet",
  "Parquet → JSON",
  "Avro Schema Validator",
  "Test Data Generator",
  "Mock SQL Data",
  "Hash Generator",
  "CSV → CREATE TABLE",
  "dbt YAML Validator",
  "JSON Schema Validator",
  "Data Type Inspector",
  "SQL Query Explainer",
];

async function expectNoSeriousViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
  const summary = serious
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.help}`)
    .join("\n");
  expect(serious, `serious/critical axe violations:\n${summary}`).toEqual([]);
}

test("home panel has no serious accessibility violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1, name: "DataEngUtils" }).waitFor();
  await expectNoSeriousViolations(page);
});

for (const name of TOOLS) {
  test(`${name} has no serious accessibility violations`, async ({ page }) => {
    await openTool(page, name);
    await page.getByRole("heading", { level: 2 }).first().waitFor();
    await expectNoSeriousViolations(page);
  });
}
