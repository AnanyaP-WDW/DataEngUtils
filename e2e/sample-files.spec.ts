import { test, expect } from "./test-fixtures";
import { openTool } from "./helpers";

test("home panel 1-click sample shortcut opens Parquet Query with live results", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Query Parquet", exact: true }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Parquet Query" }),
  ).toBeVisible();
  await expect(page.getByText("orders.parquet")).toBeVisible();
  await expect(page.getByText(/matched of 200 total/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Export CSV" })).toBeVisible();

  // Clicking the DataEngUtils logo returns to the home panel (and clears active search).
  await page.getByRole("searchbox", { name: "Search tools" }).fill("parquet");
  await page.getByRole("button", { name: "DataEngUtils" }).click();
  await expect(
    page.getByRole("button", { name: "Query Parquet", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search tools" })).toHaveValue("");
});

test("1-click sample works in Parquet Data Profiler with histograms and nulls", async ({
  page,
}) => {
  await openTool(page, "Parquet Data Profiler");
  await page.getByRole("button", { name: "Load sample file" }).click();

  await expect(page.getByText(/orders\.parquet: 200 rows/)).toBeVisible();
  await expect(page.getByRole("row", { name: /^amount_usd / })).toBeVisible();
  await expect(page.getByRole("row", { name: /^discount_code / })).toContainText("%");
});

test("1-click sample works in Parquet File Repair and salvages row groups", async ({
  page,
}) => {
  await openTool(page, "Parquet File Repair");
  await page.getByRole("button", { name: "Load sample file" }).click();

  await expect(page.getByText("2 of 3 row groups")).toBeVisible();
  await expect(page.getByText(/1 failed/)).toBeVisible();
  await expect(page.getByText(/100 rows recovered/)).toBeVisible();
  await expect(page.getByText(/50 rows lost/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download repaired .parquet" }),
  ).toBeVisible();
});

test("1-click sample works in Parquet Row Group Pruner and prunes groups", async ({
  page,
}) => {
  await openTool(page, "Parquet Row Group Pruner");
  await page.getByRole("button", { name: "Load sample file" }).click();

  await expect(page.getByText("2 of 4 row groups")).toBeVisible();
  await expect(page.getByText("pruned", { exact: true })).toHaveCount(2);
  await expect(page.getByText("scanned", { exact: true })).toHaveCount(2);
});

test("1-click sample works in Parquet Schema Evolution", async ({ page }) => {
  await openTool(page, "Parquet Schema Evolution");
  await page.getByRole("button", { name: "Load sample pair" }).click();

  await expect(page.getByText("Breaking change", { exact: true })).toBeVisible();
  await expect(page.getByText("Added columns (1)")).toBeVisible();
  await expect(page.getByText("Removed columns (1)")).toBeVisible();
  await expect(page.getByText(/type i64 → f64/)).toBeVisible();
});

test("1-click sample works in Avro File Inspector", async ({ page }) => {
  await openTool(page, "Avro File Inspector");
  await page.getByRole("button", { name: "Load sample file" }).click();

  await expect(page.getByRole("cell", { name: "amount_cents", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "null | long", exact: true })).toBeVisible();
  await expect(page.getByText("source: kafka.orders.v2")).toBeVisible();
});

test("1-click sample works in Parquet Inspector, CSV → Parquet, and Merge CSVs", async ({
  page,
}) => {
  await openTool(page, "Parquet Inspector");
  await page.getByRole("button", { name: "Load sample file" }).click();
  await expect(page.getByRole("cell", { name: "order_id", exact: true }).first()).toBeVisible();
  await expect(page.getByText("DataEngUtils sample")).toBeVisible();

  await openTool(page, "CSV → Parquet");
  await page.getByRole("button", { name: "Load sample file" }).click();
  await expect(page.getByRole("cell", { name: "order_id", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "amount_usd", exact: true }).first()).toBeVisible();

  await openTool(page, "Merge CSVs → Parquet");
  await page.getByRole("button", { name: "Load sample CSVs" }).click();
  await expect(page.getByText("Schema differences detected:")).toBeVisible();
  await expect(page.getByText(/discount_code/)).toBeVisible();
});
