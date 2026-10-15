# Plan: DataEngUtils → 100% client-side browser app (Chrome + Firefox)

## Goal

Convert the Tauri macOS app into a static, 100% client-side web app that runs
entirely in the user's browser. No server, no backend, no data leaves the device.
Chrome + Firefox. Gzip tool removed. Offline-capable PWA deployed to Cloudflare
Pages. 29 tools total (was 30, minus gzip).

## Decisions (locked)


| Decision            | Choice                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Parquet/Avro engine | Rust → WASM with `arrow-rs` (`parquet`, `arrow-csv`, `arrow-select`) + `apache-avro`, built via `wasm-pack`, run in a Web Worker |
| Tauri desktop app   | Removed entirely                                                                                                                 |
| Pro licensing       | Keep offline Ed25519 JWT gating (jose), stored in `localStorage`                                                                 |
| Hosting             | Cloudflare Pages                                                                                                                 |
| Offline             | Yes — PWA with a service worker                                                                                                  |




## Ground rules (apply to every chunk)

- **Browser baseline: Chrome ≥ 137, Firefox ≥ 129.** Driven by Ed25519 support in
WebCrypto (needed by `jose` for licence verification) and by the WebAssembly
feature baseline.
- **Zero network.** CSP `connect-src 'self'`. The wasm module imports nothing
except wasm-bindgen glue. The disabled licence revocation endpoint gets deleted.
- **Gate after every chunk:** `npm run lint && npm run typecheck && npm run test`.
Once the WASM crate exists, also `cargo test` and `wasm-pack test`.
- **Commits:** work on branch `web`, one commit per chunk.
- **Fixtures** go in `e2e/fixtures/`. Never in `/test/`, which `.gitignore`
excludes.

---



## Chunk 0: Baseline, fixtures and gzip removal

1. Remove the gzip tool:
  - Delete `src/tools/gzip/`.
  - Remove its entries in `tools.ts:197` and `tool-registry.ts:7,59`.
  - Remove `gzipCompress`/`gzipDecompress` from `tauri.ts:256-266`.
  - Delete `compress.rs`, plus `flate2` and `base64` from Cargo.
  - Update the count tests in `tools.test.ts` and `demo-pro-qa.test.ts` from 30
  to 29 tools (pro from 20 to 19).
  - Keep "gzip" as a Parquet compression codec.
2. **Generate fixtures with the existing Polars/Avro Rust code before it's
  deleted.** This gives an independent check on the new engine:
  - CSVs: comma, semicolon with a 7-line preamble, tab, pipe; two CSVs with
  mismatched columns for merging.
  - Parquet: one file per codec (snappy, gzip, zstd, none), one with multiple
  row groups, one with a nested column.
  - Avro: one null-union file.
  - Store expected outputs as JSON (schema, row counts, stats).
3. Record a baseline bundle size (`vite build`).

**Exit criteria:** gate is green. `rg -i gzip src` only matches codec options.
Fixtures and their `expected/*.json` files are committed.

**Baseline (recorded 2026-10-15, production** `vite build`**):**


| Asset                     | Raw         | Gzip          |
| ------------------------- | ----------- | ------------- |
| CSS                       | 30.37 kB    | 6.24 kB       |
| Initial JS (single chunk) | 3,801.42 kB | **870.84 kB** |


Chunk 6 targets ≤ 250 kB gzipped initial JS. The 3.8 MB chunk is the thing to
split.

---



## Chunk 1: Platform layer (replace Tauri APIs in the UI)

These swaps keep the existing call sites and function signatures where possible:


| Area                                                                      | Change                                                                                                                                                              |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage (3 `LazyStore`s: license, settings, history)                      | One `src/lib/storage.ts` on top of `localStorage`, with the same async get/set                                                                                      |
| Clipboard                                                                 | Write: `navigator.clipboard.writeText`. Read: drop automatic clipboard sniffing on startup and on tool mount (Firefox blocks it) and add an explicit "Paste" button |
| Opening the pricing URL                                                   | `<a target="_blank" rel="noopener">`                                                                                                                                |
| Global ⌘⇧D, `InstallHints`, macOS title-bar padding, dead `loadFromPaths` | Delete                                                                                                                                                              |
| `FileDropZone` / `ToolShell` / base64 file input                          | DOM drag-drop plus `<input type=file>`, reading with `File.text()` / `arrayBuffer()`                                                                                |
| `dev-log` bridge                                                          | Console only                                                                                                                                                        |


Also add a Playwright harness (Chromium and Firefox projects, run against
`vite preview`) with one smoke spec. Its network guard fails a test if any
request leaves the app's own origin.

**Exit criteria:**

- Gate is green.
- `rg "@tauri-apps" src` matches only `src/lib/tauri.ts` and the 5 file tools.
- The smoke spec passes in both browsers.
- The 24 text tools work in `npm run dev`.

---



## Chunk 2: E2E specs for the 24 non-file tools

One Playwright spec per tool, each doing input → expected output. Shared helpers
cover typing, pasting, reading output and copying.


| Tool                                                             | E2E check                                                            |
| ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| sql-formatter                                                    | Messy SQL formats as expected; switching dialect changes output      |
| json-formatter                                                   | Pretty-prints valid JSON; invalid JSON shows the error with its line |
| yaml-json                                                        | Converts both directions                                             |
| json-to-ddl / json-to-insert                                     | Postgres and BigQuery DDL or INSERT output                           |
| csv-to-ddl                                                       | Infers types from a small CSV                                        |
| cron-parser                                                      | `*/5 * * * *` gives a description and the next run times             |
| jwt-debugger                                                     | Decodes header and payload; bad token shows an error                 |
| connection-string-parser                                         | Postgres, Snowflake and Kafka strings split into fields              |
| timestamp-converter                                              | Epoch ↔ ISO conversion, timezone switch                              |
| regex-tester                                                     | Match highlighting, groups, replace                                  |
| uuid-generator                                                   | Generated v4/v7 values match the format regex                        |
| base64 / url-encode                                              | Encode/decode round-trips, including Unicode                         |
| text-diff                                                        | Added and removed lines are marked                                   |
| jsonl-inspector                                                  | Line count; bad line is flagged                                      |
| avro-schema-validator, json-schema-validator, dbt-yaml-validator | One valid and one invalid case each                                  |
| test-data-generator / mock-sql-data                              | Requested row count comes out; output is valid JSON/SQL              |
| hash-generator                                                   | Known MD5/SHA-256 vectors                                            |
| data-type-inspector                                              | Detects UUID, IP and JWT                                             |
| sql-query-explainer                                              | Lists tables, joins and CTEs                                         |


Also include licence specs:

- Without a licence, a Pro tool is locked and opens the licence modal.
- Activating with a test key (`src/test/license-keys.ts`) unlocks it and the
licence survives a reload.
- The watermark kicks in after 30 copies.

**Exit criteria:** all 24 tool specs and the licence specs pass in Chromium and
Firefox with zero non-local requests.

---



## Chunk 3: WASM engine crate `wasm/` (following the rust-wasm skill)

**Host contract** (recorded in `wasm/README.md`):


| Item                 | Value                                                               |
| -------------------- | ------------------------------------------------------------------- |
| Target               | `wasm32-unknown-unknown`                                            |
| Host                 | Browser module Web Worker (Chrome ≥137 / Firefox ≥129)              |
| Artifact             | Core module, `wasm-pack --target web`                               |
| Allowed imports      | wasm-bindgen glue only                                              |
| Threads / clock / fs | None. No `std::time`; `getrandom` uses `wasm_js` in the cdylib only |


**Layout:** a `core` module of pure logic, testable on the host, with a thin
`#[wasm_bindgen]` edge on top. Large data crosses the boundary as `Uint8Array`;
structured results via `serde-wasm-bindgen`; errors come back as a typed
`{code, message}`.

**Pure helpers ported from** `parquet.rs`**:**

- delimiter detection and resolution
- `compare_schemas`
- stats formatting
- Avro value → row conversion
- nested-type check

**Engine:** arrow-rs crates `parquet`, `arrow-csv`, `arrow-select` (concat), plus
`apache-avro`.

**Exported API:**

- `inspect_parquet(bytes)` returns metadata, row groups, stats, codecs and a
50-row preview
- `parquet_schema(bytes)`
- `parquet_to_csv(bytes, {columns, rowLimit, delimiter})` returns `Uint8Array`
- `csv_schema(bytes, opts)`
- `csv_to_parquet(bytes, {header, delimiter, skipRows, compression})` returns
`{bytes, rows, cols}`
- `validate_merge_schemas(files)`
- `merge_csvs(files, {mode: strict | permissive})`
- `inspect_avro(bytes)`

**Codecs:** snappy, gzip, lz4 and brotli are pure Rust. **zstd needs the C
library compiled to wasm32**, which requires Homebrew `llvm` clang. If that's too
painful, the fallback is to read zstd-compressed files but drop zstd from the
write options. That decision gets made at the start of this chunk.

**Tests:**

- Port the 21 existing Rust tests as host tests against the fixtures, checking
results against the Chunk 0 Polars `expected/*.json`.
- `wasm-pack test --headless --chrome` and `--firefox`.
- One vitest integration test that loads the built `pkg/` with `initSync` and
runs inspect and convert on the fixtures. Per the skill, this catches stale
glue code or a missing `.wasm`.

**Exit criteria:**

- `cargo test` passes.
- `wasm-pack test` passes in both browsers.
- `wasm-tools validate --features=wasm2` passes.
- `wasm-tools print … | grep '(import '` shows only `wbg` imports.
- The `.wasm` is ≤ 3 MB gzipped, with raw and gzipped sizes logged.
- All fixture results match the Polars baseline.

---



## Chunk 4: Worker + the 5 file tools

1. `src/lib/engine.ts`: a small `postMessage` RPC to a module worker that
  lazy-loads the wasm. It passes buffers as transferables and forwards
   merge-progress messages. This replaces the 8 `invoke` calls and the
   `onMergeProgress` event listener.
2. `FileToolZone`:
  - `SelectedFile` becomes `{ file: File }`.
  - Uses DOM drag-drop plus `<input type=file multiple accept>`.
  - Dedupes by name, size and `lastModified`.
3. Saving: `promptSavePath` and `showInFinder` become `downloadBlob(bytes, name)`
  via an `<a download>` link, which works in both browsers. "Show in Finder"
   becomes "Download again".
4. Size guard: warn above 512 MB and refuse above ~1.5 GB.
  - `// ponytail:` comment noting the ceiling is the wasm32 memory limit plus
   in-memory processing; the upgrade path is row-group streaming.
5. Delete `src/lib/tauri.ts` (keep the pure helpers in `src/lib/files.ts`).
  Rewrite `tauri.test.ts` as `engine.test.ts`.
6. E2E specs for the 5 file tools:


| Tool                  | E2E check                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| parquet-inspector     | Each codec fixture shows the correct rows, row groups and stats; **Convert to CSV** downloads a CSV with the right row count |
| csv-to-parquet        | Each delimiter; preamble skip; downloaded file re-inspects correctly                                                         |
| parquet-to-csv        | Column selection, row limit, each delimiter; nested-column fixture shows a clear error                                       |
| merge-csvs-to-parquet | Permissive merge gives the union of columns; strict merge shows a mismatch error; progress is shown                          |
| avro-file-inspector   | Record count, nullable field, preview                                                                                        |


**Exit criteria:** all 29 tool specs pass in Chromium and Firefox. No
`@tauri-apps` imports remain. The network guard stays green.

---



## Chunk 5: Remove Tauri

1. Copy `src-tauri/icons` to `public/icons` first.
2. Delete:
  - `src-tauri/`, all `@tauri-apps/*` packages and the `tauri` script
  - `release.yml` and the Rust job in `ci.yml`
  - the Tauri-specific Vite settings (port 1420, `TAURI_DEV_HOST`, HMR port, the
  src-tauri watch ignore); the `jose` browser alias stays
  - the "requires macOS 14" licence error, which becomes "update your browser"
3. Update `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `plan.md` and
  `design_spec.md`.

**Exit criteria:** `rg -i tauri --glob '!*.md'` is empty. Gate, `vite build` and
the full E2E suite are green.

---



## Chunk 6: PWA, security and performance

1. `vite-plugin-pwa`: manifest, icons, precaching of everything including the
  `.wasm`, and an update prompt.
2. `public/_headers` for Cloudflare:
  - CSP: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval';  worker-src 'self'; connect-src 'self'; img-src 'self' data:;  style-src 'self' 'unsafe-inline'; frame-ancestors 'none'`
  - plus `Referrer-Policy: no-referrer` and `Permissions-Policy`
3. Code-split every tool with `React.lazy` in `tool-registry.ts`.
  `node-sql-parser` and the wasm engine load only on demand.

**Exit criteria:**

- Playwright offline test passes: after the first load, `context.setOffline(true)`
and every tool still works, including the wasm ones.
- The app is installable in Chrome.
- The CSP header causes zero console violations across the full suite.
- Initial JS is ≤ 250 KB gzipped.

---



## Chunk 7: Polish and usability

- Web layout: responsive down to 1024 px, with a collapsible sidebar under that.
- The home panel says "Runs 100% in your browser, files never leave your device."
- Consistent loading, empty and error states. The first wasm load shows a spinner.
- Keyboard: ⌘K tool search; focus rings visible.
- Light/dark theme follows the system setting.
- Accessibility: `@axe-core/playwright` runs against every tool page.
- Visual check: screenshot of each tool in light and dark, in both browsers.

**Exit criteria:**

- Zero serious or critical axe violations.
- Lighthouse (production build): Performance ≥ 90, Accessibility ≥ 95, Best
Practices ≥ 95, PWA installable.
- No console errors during the full E2E run.
- Screenshots reviewed.

---



## Chunk 8: CI/CD on Cloudflare Pages

1. `ci.yml` runs on Ubuntu:
  - lint, typecheck, vitest
  - `cargo test`, then `wasm-pack build` and `wasm-pack test` in Chrome and Firefox
  - `vite build`
  - Playwright in Chromium and Firefox
  - wasm size budget check
2. `deploy.yml` runs `wrangler pages deploy dist`. Every PR gets a preview URL;
  `main` deploys to production.
3. Pin versions of wasm-pack, wasm-bindgen (matching `Cargo.lock`) and Playwright.

**Exit criteria:** a PR produces a green CI run and a working preview URL. A smoke
E2E run against the preview URL passes. Production is deployed.

---



## Definition of done

- 29 tools work in Chrome ≥137 and Firefox ≥129, each with a passing E2E spec in
both browsers.
- Unit, Rust host and wasm browser tests all pass.
- Zero requests leave the app's own origin; offline mode works.
- Tauri is fully removed.
- Deployed on Cloudflare Pages.



## Risks and fallbacks


| Risk                                                                            | Fallback                                                                                     |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| zstd C build for wasm32                                                         | Read zstd files but write only snappy, gzip, lz4 or brotli (decided at the start of Chunk 3) |
| arrow-rs type names differ from Polars (e.g. `Int64` vs `i64`) in the schema UI | Map them in `core` so labels match the old UI, and update snapshot expectations              |
| Very large files                                                                | Size guard now; row-group streaming later                                                    |
| Licence gating is client-side, so anyone can bypass it                          | Accepted (by design)                                                                         |


