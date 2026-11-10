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

test("parquet query filters, projects, and exports", async ({ page }) => {
  await openTool(page, "Parquet Query");
  await page.locator(fileInput).setInputFiles(fixture("parquet/people_snappy.parquet"));

  // Projection: keep only id and name.
  await page.locator("tr", { hasText: "age" }).getByRole("checkbox").uncheck();
  await page.locator("tr", { hasText: "city" }).getByRole("checkbox").uncheck();

  // Filter age > 30.
  await page.getByLabel("Column 1").selectOption("age");
  await page.getByLabel("Operator 1").selectOption("gt");
  await page.getByLabel("Value 1").fill("30");

  // Preview shows the filtered head without exposing exports.
  await page.getByRole("button", { name: "Preview first 100" }).click();
  await expect(page.getByText(/Preview ·/)).toBeVisible();
  await expect(page.getByText(/2 matched of 5 total/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Export CSV" })).toHaveCount(0);

  await page.getByRole("button", { name: "Run query" }).click();

  await expect(page.getByText(/2 matched of 5 total/)).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "id", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "age", exact: true })).toBeHidden();

  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export CSV" }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe("people_snappy.csv");
  expect(readFileSync((await csv.path())!, "utf8")).toBe("id,name\n3,Carol\n4,Dan\n");

  const [json] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export JSON" }).click(),
  ]);
  expect(JSON.parse(readFileSync((await json.path())!, "utf8"))).toEqual([
    { id: 3, name: "Carol" },
    { id: 4, name: "Dan" },
  ]);
});

test("schema evolution reports added columns and compatibility", async ({ page }) => {
  await openTool(page, "Parquet Schema Evolution");
  await page
    .locator(fileInput)
    .setInputFiles([
      fixture("parquet/schema_a.parquet"),
      fixture("parquet/schema_b.parquet"),
    ]);

  // a -> b adds `email`: backward compatible, forward breaking.
  await expect(page.getByText("Compatible", { exact: true })).toBeVisible();
  await expect(page.getByText("Added columns (1)")).toBeVisible();
  await expect(page.getByRole("cell", { name: "email", exact: true })).toBeVisible();

  await page.getByLabel("Compatibility mode").selectOption("forward");
  await expect(page.getByText("Breaking change", { exact: true })).toBeVisible();

  // a -> c retypes `name` str -> i64 (re-open to reset the file list).
  await openTool(page, "Parquet Schema Evolution");
  await page
    .locator(fileInput)
    .setInputFiles([
      fixture("parquet/schema_a.parquet"),
      fixture("parquet/schema_c.parquet"),
    ]);
  await expect(page.getByText(/type str → i64/)).toBeVisible();
});

test("data profiler reports per-column statistics", async ({ page }) => {
  await openTool(page, "Parquet Data Profiler");
  await page.locator(fileInput).setInputFiles(fixture("parquet/profile.parquet"));

  await expect(page.getByText(/100 rows/)).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Distribution" })).toBeVisible();
  await expect(page.getByRole("row", { name: /^id / })).toContainText("49.50");
  await expect(page.getByRole("row", { name: /^note / })).toContainText("10 (10.0%)");
  await expect(page.getByRole("row", { name: /^category / })).toContainText("a (34)");
});

test("file repair recovers readable row groups", async ({ page }) => {
  await openTool(page, "Parquet File Repair");
  await page.locator(fileInput).setInputFiles(fixture("parquet/damaged.parquet"));
  await page.getByRole("button", { name: "Repair", exact: true }).click();

  await expect(page.getByText(/of 3 row groups/)).toBeVisible();
  await expect(page.getByText(/failed/)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download repaired .parquet" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("damaged-repaired.parquet");

  // The repaired output is a valid Parquet file.
  const repaired = await download.path();
  await openTool(page, "Parquet Inspector");
  await page.locator(fileInput).setInputFiles(repaired!);
  await expect(page.getByRole("cell", { name: "id", exact: true }).first()).toBeVisible();
});
