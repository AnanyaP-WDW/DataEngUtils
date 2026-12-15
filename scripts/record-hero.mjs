// Record a crisp, 10-second launch-day hero GIF of DataEngUtils for README.md.
//
//   npm run build && node scripts/record-hero.mjs
//
// Captures lossless PNG frames directly from the production build in Chromium
// (dark mode, 1200x740) with a smooth synthetic cursor, click ripples, and a
// header-aligned beat caption, then encodes a 2-pass Lanczos palette GIF via
// ffmpeg's concat demuxer (zero VP9 artifacts, razor-sharp typography, tiny size).

import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const PORT = 4175;
const BASE = `http://localhost:${PORT}`;
const VIEWPORT = { width: 1200, height: 740 };
const OUT_GIF = path.resolve("docs/hero.gif");

async function waitForServer(url, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // server not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

const OVERLAY_SCRIPT = () => {
  window.__heroOverlay = {
    cursorX: 740,
    cursorY: 420,
    init() {
      if (document.getElementById("__hero-cursor")) return;

      const style = document.createElement("style");
      style.textContent = `
        #__hero-cursor {
          position: fixed;
          top: 0;
          left: 0;
          width: 24px;
          height: 24px;
          pointer-events: none;
          z-index: 99999;
          transform: translate3d(740px, 420px, 0);
          filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.55));
        }
        #__hero-ripple {
          position: fixed;
          width: 34px;
          height: 34px;
          margin-left: -17px;
          margin-top: -17px;
          border-radius: 9999px;
          border: 2.5px solid #3b9eff;
          background: rgba(10, 132, 255, 0.24);
          pointer-events: none;
          z-index: 99998;
          opacity: 0;
          transform: scale(0.3);
        }
        #__hero-badge {
          position: fixed;
          left: 256px;
          top: 8px;
          z-index: 99990;
          display: flex;
          align-items: center;
          gap: 8px;
          height: 32px;
          padding: 0 13px;
          border-radius: 9999px;
          border: 1px solid rgba(59, 158, 255, 0.45);
          background: rgba(15, 18, 24, 0.96);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
          color: #f5f7fa;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
          font-size: 12.5px;
          font-weight: 600;
          letter-spacing: -0.01em;
          white-space: nowrap;
          pointer-events: none;
        }
        #__hero-badge-dot {
          width: 8px;
          height: 8px;
          border-radius: 9999px;
          background: #0a84ff;
          box-shadow: 0 0 8px rgba(10, 132, 255, 0.9);
          flex-shrink: 0;
        }
        #__hero-badge-tag {
          color: #58a6ff;
          font-family: ui-monospace, "SF Mono", Menlo, monospace;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
        }
        #__hero-badge-sep {
          color: rgba(255, 255, 255, 0.3);
        }
      `;
      document.head.appendChild(style);

      const cursor = document.createElement("div");
      cursor.id = "__hero-cursor";
      cursor.innerHTML = `
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none">
          <path d="M4.5 2.5L19.5 11.8L12.6 13.4L9.2 19.8L4.5 2.5Z"
                fill="#ffffff" stroke="#0b0d12" stroke-width="1.6" stroke-linejoin="round"/>
        </svg>
      `;
      document.body.appendChild(cursor);

      const ripple = document.createElement("div");
      ripple.id = "__hero-ripple";
      document.body.appendChild(ripple);

      const badge = document.createElement("div");
      badge.id = "__hero-badge";
      badge.innerHTML = `
        <span id="__hero-badge-dot"></span>
        <span id="__hero-badge-tag"></span>
        <span id="__hero-badge-sep">·</span>
        <span id="__hero-badge-text"></span>
      `;
      document.body.appendChild(badge);
    },
    setCursor(x, y) {
      this.init();
      this.cursorX = x;
      this.cursorY = y;
      const el = document.getElementById("__hero-cursor");
      el.style.transform = `translate3d(${x - 4}px, ${y - 2}px, 0)`;
    },
    setRipple(x, y, progress) {
      this.init();
      const el = document.getElementById("__hero-ripple");
      if (progress <= 0 || progress >= 1) {
        el.style.opacity = "0";
        return;
      }
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      const scale = 0.4 + progress * 1.15;
      const opacity = (1 - progress) * 0.9;
      el.style.transform = `scale(${scale.toFixed(2)})`;
      el.style.opacity = opacity.toFixed(2);
    },
    setBadge(tag, text) {
      this.init();
      document.getElementById("__hero-badge-tag").textContent = tag;
      document.getElementById("__hero-badge-text").textContent = text;
    },
  };
};

class FrameRecorder {
  constructor(page, dir) {
    this.page = page;
    this.dir = dir;
    this.entries = [];
  }

  async snap(durationSec) {
    const index = String(this.entries.length).padStart(4, "0");
    const filePath = path.join(this.dir, `f_${index}.png`);
    await this.page.screenshot({ path: filePath, animations: "disabled" });
    this.entries.push({ filePath, durationSec });
  }

  async setCaption(tag, text) {
    await this.page.evaluate(([t, msg]) => window.__heroOverlay.setBadge(t, msg), [tag, text]);
  }

  async glideClick(locator, steps = 9) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error("Target locator has no bounding box");
    const targetX = box.x + box.width / 2;
    const targetY = box.y + box.height / 2;
    const start = await this.page.evaluate(() => ({
      x: window.__heroOverlay.cursorX,
      y: window.__heroOverlay.cursorY,
    }));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const x = start.x + (targetX - start.x) * eased;
      const y = start.y + (targetY - start.y) * eased;
      await this.page.evaluate(([cx, cy]) => window.__heroOverlay.setCursor(cx, cy), [x, y]);
      await this.snap(0.032);
    }

    // Crisp 3-frame click ripple + real click
    await this.page.evaluate(([cx, cy]) => window.__heroOverlay.setRipple(cx, cy, 0.2), [targetX, targetY]);
    await this.snap(0.04);
    await locator.click();
    await this.page.evaluate(([cx, cy]) => window.__heroOverlay.setRipple(cx, cy, 0.6), [targetX, targetY]);
    await this.snap(0.04);
    await this.page.evaluate(([cx, cy]) => window.__heroOverlay.setRipple(cx, cy, 1), [targetX, targetY]);
  }

  async smoothScrollMain(targetTop, steps = 8) {
    const startTop = await this.page.evaluate(() => {
      const el = document.querySelector("main > div");
      return el ? el.scrollTop : 0;
    });
    const maxTop = await this.page.evaluate(() => {
      const el = document.querySelector("main > div");
      return el ? el.scrollHeight - el.clientHeight : 0;
    });
    const clampedTarget = Math.min(targetTop, maxTop);
    if (Math.abs(clampedTarget - startTop) < 4) return;

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const y = Math.round(startTop + (clampedTarget - startTop) * eased);
      await this.page.evaluate((top) => {
        const el = document.querySelector("main > div");
        if (el) el.scrollTop = top;
      }, y);
      await this.snap(0.036);
    }
  }

  writeConcatManifest(manifestPath) {
    const lines = [];
    for (const entry of this.entries) {
      lines.push(`file '${entry.filePath.replace(/'/g, "'\\''")}'`);
      lines.push(`duration ${entry.durationSec.toFixed(3)}`);
    }
    // ffmpeg concat requires repeating the last file without duration to hold its final frame.
    const last = this.entries[this.entries.length - 1];
    lines.push(`file '${last.filePath.replace(/'/g, "'\\''")}'`);
    writeFileSync(manifestPath, `${lines.join("\n")}\n`, "utf8");
  }
}

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "dataengutils-hero-"));
const server = spawn(
  "npx",
  ["vite", "preview", "--port", String(PORT), "--strictPort"],
  { stdio: "ignore" },
);

try {
  await waitForServer(BASE);

  const browser = await chromium.launch();
  const context = await browser.newContext({
    colorScheme: "dark",
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
  });
  await context.addInitScript(OVERLAY_SCRIPT);

  const page = await context.newPage();

  // Warm up page + WASM engine before capturing frame 0.
  await page.goto(BASE);
  await page.getByRole("button", { name: "Query Parquet", exact: true }).waitFor();
  await page.getByRole("button", { name: "Query Parquet", exact: true }).click();
  await page.getByText(/matched of 200 total/).waitFor();
  await page.getByRole("button", { name: "DataEngUtils" }).click();
  await page.getByRole("button", { name: "Query Parquet", exact: true }).waitFor();
  await page.evaluate(() => window.__heroOverlay.setCursor(740, 420));

  const rec = new FrameRecorder(page, tmpDir);

  // ── BEAT 1: Home → 1-click Parquet Query (live filtered rows!) ──────────
  await rec.setCaption("100% WASM", "Zero server upload · Try Parquet/Avro in 1 click");
  await rec.snap(0.75);
  await rec.glideClick(page.getByRole("button", { name: "Query Parquet", exact: true }), 8);
  await page.getByText(/matched of 200 total/).waitFor();
  await page.getByRole("region", { name: "Query results" }).waitFor();
  await rec.setCaption("Parquet Query", "Filter rows, project columns & export locally");
  await rec.snap(0.28);
  await rec.smoothScrollMain(9999, 9);
  await rec.snap(2.15);

  // ── BEAT 2: Parquet Data Profiler (histograms, nulls, top values) ───────
  await rec.glideClick(page.getByRole("button", { name: "Parquet Data Profiler" }), 8);
  await page.getByRole("button", { name: "Load sample file" }).waitFor();
  await rec.glideClick(page.getByRole("button", { name: "Load sample file" }), 7);
  await page.getByText(/orders\.parquet: 200 rows/).waitFor();
  await rec.setCaption("Data Profiler", "Instant histograms, null %, distincts & top values");
  await rec.smoothScrollMain(9999, 7);
  await rec.snap(2.15);

  // ── BEAT 3: Parquet File Repair (salvage corrupt row groups) ────────────
  await rec.glideClick(page.getByRole("button", { name: "Parquet File Repair" }), 8);
  await page.getByRole("button", { name: "Load sample file" }).waitFor();
  await rec.glideClick(page.getByRole("button", { name: "Load sample file" }), 7);
  await page.getByText("2 of 3 row groups").waitFor();
  await rec.setCaption("Parquet Repair", "Salvage readable row groups from corrupt files");
  await rec.snap(2.0);

  // ── BEAT 4: Parquet Row Group Pruner (predicate pushdown stats) ─────────
  await rec.glideClick(page.getByRole("button", { name: "Parquet Row Group Pruner" }), 8);
  await page.getByRole("button", { name: "Load sample file" }).waitFor();
  await rec.glideClick(page.getByRole("button", { name: "Load sample file" }), 7);
  await page.getByText("2 of 4 row groups").waitFor();
  await rec.setCaption("Row Group Pruner", "Predicate pushdown on stats · 0 bytes uploaded");
  await rec.smoothScrollMain(9999, 6);
  await rec.snap(2.15);

  await context.close();
  await browser.close();

  const manifestPath = path.join(tmpDir, "frames.txt");
  rec.writeConcatManifest(manifestPath);

  mkdirSync(path.dirname(OUT_GIF), { recursive: true });
  // 2x Retina PNGs downscaled to 960px with Lanczos -> razor-sharp text & zero VP9 noise.
  const filter = [
    "scale=960:-1:flags=lanczos,split[s0][s1]",
    "[s0]palettegen=max_colors=256:stats_mode=diff[p]",
    "[s1][p]paletteuse=dither=none:diff_mode=rectangle",
  ].join(";");

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      manifestPath,
      "-vf",
      filter,
      "-loop",
      "0",
      OUT_GIF,
    ],
    { stdio: "inherit" },
  );

  const totalSec = rec.entries.reduce((sum, entry) => sum + entry.durationSec, 0);
  const bytes = statSync(OUT_GIF).size;
  console.log(
    `\nWrote ${OUT_GIF} (${rec.entries.length} frames, ${totalSec.toFixed(1)}s, ${(bytes / 1024).toFixed(1)} KB)`,
  );
} finally {
  server.kill();
  rmSync(tmpDir, { recursive: true, force: true });
}
