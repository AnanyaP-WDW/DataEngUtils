// Capture a screenshot of the home panel and every tool in light and dark mode,
// in both Chromium and Firefox. Output goes to screenshots/ (gitignored).
//
//   npm run screenshots
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, firefox } from "@playwright/test";

const PORT = 4174;
const BASE = `http://localhost:${PORT}`;
const OUT = path.resolve("screenshots");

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

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function waitForServer(url, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`server did not start: ${url}`);
}

const server = spawn(
  "npx",
  ["vite", "preview", "--port", String(PORT), "--strictPort"],
  { stdio: "ignore" },
);

try {
  await waitForServer(BASE);

  for (const [engineName, engine] of [
    ["chromium", chromium],
    ["firefox", firefox],
  ]) {
    const browser = await engine.launch();
    for (const theme of ["light", "dark"]) {
      const dir = path.join(OUT, engineName, theme);
      mkdirSync(dir, { recursive: true });
      const context = await browser.newContext({
        colorScheme: theme,
        viewport: { width: 1440, height: 900 },
      });
      await context.addInitScript(() => {
        localStorage.setItem(
          "dataengutils:license.json:state",
          JSON.stringify({
            copyCount: 0,
            licensed: true,
            licenseKey: "screenshots",
            licenseEmail: "qa@dataengutils.com",
            licenseType: "personal",
            nudgeDismissedPermanently: false,
            lastRevocationCheck: null,
          }),
        );
      });
      const page = await context.newPage();
      await page.goto(BASE);
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.screenshot({ path: path.join(dir, "00-home.png") });

      for (const [index, tool] of TOOLS.entries()) {
        await page.getByRole("button", { name: tool }).click();
        await page.getByRole("heading", { level: 2 }).first().waitFor();
        await page.waitForTimeout(150);
        const prefix = String(index + 1).padStart(2, "0");
        await page.screenshot({ path: path.join(dir, `${prefix}-${slug(tool)}.png`) });
      }
      await context.close();
      console.log(`captured ${engineName}/${theme}`);
    }
    await browser.close();
  }
} finally {
  server.kill();
}

console.log(`screenshots written to ${OUT}`);
