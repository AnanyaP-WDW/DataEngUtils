import { readFileSync } from "node:fs";
import path from "node:path";
import type { Download, Page } from "@playwright/test";
import { licensedTest as test, expect } from "./test-fixtures";
import { openTool } from "./helpers";

const fixture = (relative: string) => path.resolve("e2e/fixtures", relative);
const fileInput = '[data-testid="file-tool-input"]';

async function readDownload(download: Download): Promise<string> {
  const filePath = await download.path();
  if (!filePath) throw new Error("download has no path");
  return readFileSync(filePath, "utf8");
}

async function convertAndDownload(page: Page, button: string): Promise<Download> {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: button }).click(),
  ]);
  return download;
}

test("parquet-inspector shows metadata and exports CSV", async ({ page }) => {
  await openTool(page, "Parquet Inspector");
  await page.locator(fileInput).setInputFiles(fixture("parquet/people_snappy.parquet"));

  await expect(page.getByRole("cell", { name: "id", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "i64", exact: true }).first()).toBeVisible();
  await expect(page.getByText("Polars")).toBeVisible();
  await expect(page.getByText("Snappy").first()).toBeVisible();
  await expect(page.getByText('"Alice"').first()).toBeVisible();

  const download = await convertAndDownload(page, "Convert to CSV");
  expect(download.suggestedFilename()).toBe("people_snappy.csv");
  const csv = await readDownload(download);
  const lines = csv.trim().split("\n");
  expect(lines[0]).toBe("id,name,age,city");
  expect(lines).toHaveLength(6);
});

test("csv-to-parquet handles delimiter and preamble, and re-inspects", async ({
  page,
}) => {
  await openTool(page, "CSV → Parquet");
  await page.locator(fileInput).setInputFiles(fixture("csv/preamble_semicolon.csv"));
  await page.getByLabel("Skip leading rows").fill("7");
  await page.getByRole("button", { name: "Preview Schema" }).click();
  await expect(page.getByRole("cell", { name: "Title", exact: true }).first()).toBeVisible();

  const download = await convertAndDownload(page, "Convert and Download");
  expect(download.suggestedFilename()).toBe("preamble_semicolon.parquet");
  const downloadedPath = await download.path();
  await expect(page.getByText(/Rows: 5/)).toBeVisible();

  // The downloaded Parquet re-inspects to the same schema and data.
  await openTool(page, "Parquet Inspector");
  await page.locator(fileInput).setInputFiles(downloadedPath!);
  await expect(page.getByRole("cell", { name: "Title", exact: true }).first()).toBeVisible();
  await expect(page.getByText('"Widget"').first()).toBeVisible();
});

test("parquet-to-csv honours column selection and rejects nested columns", async ({
  page,
}) => {
  await openTool(page, "Parquet → CSV");
  await page.locator(fileInput).setInputFiles(fixture("parquet/people_snappy.parquet"));
  await expect(page.getByRole("cell", { name: "age", exact: true }).first()).toBeVisible();

  await page.locator("tr", { hasText: "age" }).getByRole("checkbox").uncheck();
  const download = await convertAndDownload(page, "Convert and Download");
  const csv = await readDownload(download);
  expect(csv.trim().split("\n")[0]).toBe("id,name,city");

  await page.locator(fileInput).setInputFiles(fixture("parquet/nested.parquet"));
  await page.getByRole("button", { name: "Convert and Download" }).click();
  await expect(page.getByRole("alert")).toContainText("nested columns");
});

test("merge-csvs-to-parquet merges permissively and rejects strict mismatch", async ({
  page,
}) => {
  await openTool(page, "Merge CSVs → Parquet");
  await page
    .locator(fileInput)
    .setInputFiles([fixture("csv/merge_a.csv"), fixture("csv/merge_b.csv")]);

  const download = await convertAndDownload(page, "Merge and Download");
  expect(download.suggestedFilename()).toBe("merge_a_merged.parquet");
  await expect(page.getByText(/Columns: 3/)).toBeVisible();
  await expect(page.getByText(/Rows: 4/)).toBeVisible();

  await page.getByRole("radio", { name: /Strict/ }).check();
  await page.getByRole("button", { name: "Merge and Download" }).click();
  await expect(page.getByRole("alert")).toContainText("Schema mismatch");
});

test("avro-file-inspector shows schema, nullable fields, and preview", async ({
  page,
}) => {
  await openTool(page, "Avro File Inspector");
  await page.locator(fileInput).setInputFiles(fixture("avro/events.avro"));

  await expect(page.getByRole("cell", { name: "optional_note", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "null | string", exact: true })).toBeVisible();
  await expect(page.getByText('"created"')).toBeVisible();
  await expect(page.getByText('"changed"')).toBeVisible();
});
