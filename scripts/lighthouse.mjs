// Lighthouse budget check against the production build.
//
//   npm run build && npm run lighthouse
//
// Asserts Performance >= 90, Accessibility >= 95, Best Practices >= 95.
// (Lighthouse 12+ removed the PWA category; installability is covered by the
// manifest + service-worker E2E tests in e2e/pwa.spec.ts.)
import { spawn } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 4175;
const BASE = `http://localhost:${PORT}`;
const BUDGETS = { performance: 90, accessibility: 95, "best-practices": 95 };

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = globSync(
    path.join(os.homedir(), "Library/Caches/ms-playwright/chromium-*/**/Google Chrome for Testing"),
  );
  if (candidates.length > 0) return candidates[0];
  const system = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (existsSync(system)) return system;
  return undefined;
}

async function waitForServer(url, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`server did not start: ${url}`);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))));
  });
}

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
});

const reportPath = path.resolve("lighthouse-report.json");

try {
  await waitForServer(BASE);
  const chromePath = findChrome();
  await run(
    "npx",
    [
      "lighthouse",
      BASE,
      "--only-categories=performance,accessibility,best-practices",
      "--output=json",
      `--output-path=${reportPath}`,
      "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
      "--quiet",
    ],
    { env: { ...process.env, ...(chromePath ? { CHROME_PATH: chromePath } : {}) } },
  );

  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  let failed = false;
  for (const [category, budget] of Object.entries(BUDGETS)) {
    const score = Math.round((report.categories[category]?.score ?? 0) * 100);
    const ok = score >= budget;
    if (!ok) failed = true;
    console.log(`${ok ? "PASS" : "FAIL"}  ${category}: ${score} (budget ${budget})`);
  }
  if (failed) process.exitCode = 1;
} finally {
  server.kill();
}
