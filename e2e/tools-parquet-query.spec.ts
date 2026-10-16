import { readFileSync } from "node:fs";
import path from "node:path";
import { licensedTest as test, expect } from "./test-fixtures";
import { openTool } from "./helpers";

const fixture = (relative: string) => path.resolve("e2e/fixtures", relative);
const fileInput = '[data-testid="file-tool-input"]';

test("row-group pruner explains which groups a filter can skip", async ({ page }) => {
  await openTool(page, "Parquet Row Group Pruner");
  await page.locator(fileInput).setInputFiles(fixture("parquet/multi_row_group.parquet"));

  // First condition defaults to the first comparable column (id); set id > 4.
  await page.getByLabel("Operator 1").selectOption("gt");
  await page.getByLabel("Value 1").fill("4");
  await page.getByRole("button", { name: "Analyze filter" }).click();

  await expect(page.getByText("2 of 3 row groups")).toBeVisible();
  // Two row groups are pruned, one is scanned.
  await expect(page.getByText("pruned", { exact: true })).toHaveCount(2);
  await expect(page.getByText("scanned", { exact: true })).toHaveCount(1);
});

test("parquet → json exports schema, preview, and all rows", async ({ page }) => {
  await openTool(page, "Parquet → JSON");
  await page.locator(fileInput).setInputFiles(fixture("parquet/people_snappy.parquet"));

  const output = page.getByLabel("JSON result");
  await expect(output).toContainText('"name"');
  await expect(output).toContainText("Alice");

  await page.getByLabel("JSON output mode").selectOption("rows");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download .json" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("people_snappy.json");

  const filePath = await download.path();
  const parsed = JSON.parse(readFileSync(filePath!, "utf8"));
  expect(parsed).toHaveLength(5);
  expect(parsed[0]).toEqual({ id: 1, name: "Alice", age: 30, city: "London" });
});
