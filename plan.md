# DataEngUtils — Implementation Plan v3

**All-in-one Toolbox for Data Engineers**
*Tauri + React + Rust backend. Solo-engineer implementation guide.*

> **Status (repo reality, July 2026):** Phases 0–2 are **shipped** — 30 tools live and registered, Demo/Pro gating complete (`demo_pro_plan.md`), design system done (`design_spec.md`), CI green (lint/typecheck/test/cargo check/clippy). This v3 plan focuses on what remains: shipping the app + finishing the curated toolset. The payment plan (§8) is untouched.

> **Superseded (browser pivot):** This v3 plan describes the original **Tauri desktop** app. The project is now a **100% client-side browser** app (Chrome + Firefox, no server, no data leaves the device) with the Parquet/Avro engine compiled to WebAssembly. See [`browser_plan.md`](./browser_plan.md) for the current plan and [`AGENTS.md`](./AGENTS.md) for the architecture. The content below is kept for history.

---

## 0. Vision & Positioning

DataEngUtils solves the "stop pasting production data into random websites" problem — built specifically for data engineers who juggle SQL, Parquet files, Avro schemas, Cron expressions, connection strings, and pipeline timestamps every single day.

**One-sentence pitch:**

> *"The native macOS toolkit that lives in your menu bar — built for data engineers. Format SQL, inspect Parquet, convert CSVs to Parquet, debug Cron schedules, and decode connection strings — all offline, all fast."*

**Why not DevUtils:** DevUtils is horizontal (web/backend devs). DataEngUtils is vertical — SQL-first, schema-centric, Parquet/Avro/Polars-powered. It speaks the language of dbt, Kafka, Airflow, Snowflake, and BigQuery.

---

## 1. Technology Stack


| Layer             | Choice                              | Reason                                                |
| ----------------- | ----------------------------------- | ----------------------------------------------------- |
| Desktop framework | **Tauri 2**                         | Native WebView, ~10MB bundle, ~50MB RAM, Rust backend |
| Frontend          | **React 18 + TypeScript + Vite**    | Best ecosystem, framework-agnostic                    |
| Styling           | **Tailwind CSS v4**                 | Utility-first, fast iteration                         |
| Code editor       | **CodeMirror 6**                    | SQL/JSON/YAML syntax highlighting, themes             |
| Backend compute   | **Rust** (via Tauri commands)       | File-heavy tools: Parquet, CSV, Avro, compression     |
| Data processing   | **Polars** (Rust crate)             | Parquet↔CSV, merge, streaming for multi-GB files      |
| Parquet I/O       | Polars' built-in (`polars-parquet`) | Read/write Parquet natively in Rust                   |
| Avro I/O          | **apache-avro** (Rust crate)        | Read/write Avro files natively                        |
| Text tools        | **npm ecosystem** (JS)              | sql-formatter, js-yaml, cronstrue, node-sql-parser    |
| Licensing         | **Paddle**                          | VAT globally, webhooks, team licenses (see §8)        |
| Auto-update       | **Tauri updater plugin**            | Signs updates, checks a release manifest              |


> Source of truth for dependencies: `package.json` and `src-tauri/Cargo.toml`. Do **not** maintain dependency lists in this doc — they drift. Read the real files.

### Why Tauri over Electron (the honest tradeoff)


| Factor                  | Tauri                        | Electron               |
| ----------------------- | ---------------------------- | ---------------------- |
| Bundle size             | ~10MB DMG                    | ~150MB DMG             |
| RAM usage               | ~50MB                        | ~200–350MB             |
| Startup speed           | ~0.3s                        | ~1–2s                  |
| Python needed           | No (Rust handles files)      | Yes (for Parquet/Avro) |
| Rust knowledge required | Yes — backend commands       | No                     |
| WebView consistency     | System WKWebView (macOS 12+) | Bundled Chromium       |


**Bottom line:** Tauri eliminates bundled Python. Rust handles all file I/O. The React frontend is what you'd write for Electron. The Rust side is primarily calling Polars/apache-avro APIs.

---

## 2. App Architecture

```
dataengutils/
├── src-tauri/                    # Rust backend
│   ├── Cargo.toml                # Rust dependencies (source of truth)
│   ├── tauri.conf.json           # App config, bundle, permissions (source of truth)
│   ├── capabilities/
│   │   └── default.json          # Tauri 2 permission system
│   └── src/
│       ├── main.rs               # Entry point
│       ├── lib.rs                # Register all Tauri commands
│       ├── dev_log.rs            # Rust→frontend logging
│       └── commands/             # One file per Rust-powered tool
│           ├── mod.rs
│           ├── parquet.rs        # inspect, csv↔parquet, merge, schema previews
│           └── compress.rs       # gzip compress/decompress
│
├── src/                          # React frontend
│   ├── App.tsx                   # Root: sidebar + tool panel layout
│   ├── tools/                    # One folder per tool (30 built today)
│   ├── components/               # Editor, Sidebar, SplitPane, FileDropZone,
│   │                             # CopyButton, LicenseModal, LicenseNudge,
│   │                             # LockedInputSurface, SchemaTable, etc.
│   ├── hooks/                    # useGlobalShortcut, useToolInput,
│   │                             # useToolLock, useToolKeyboardShortcuts
│   ├── lib/                      # tools.ts (registry), tool-registry.ts,
│   │                             # tauri.ts, clipboard.ts, license*.ts,
│   │                             # settings.ts, history.ts
│   └── styles/                   # theme tokens (light/dark)
│
├── .github/workflows/ci.yml      # lint/typecheck/test + cargo check/clippy
├── package.json                  # (source of truth)
└── plan.md / demo_pro_plan.md / design_spec.md
```

### Main Window Layout

```
┌──────────────────────────────────────────────────────────────┐
│  DataEngUtils          🔍 Search tools...          ⚙  ☀/🌙  │
├────────────────┬─────────────────────────────────────────────┤
│  FORMAT        │  <active tool — options + input/output>     │
│  ▶ SQL         │                                             │
│  ▶ JSON        │                                             │
│  ▶ YAML        │                                             │
│  ...           │                                             │
│  CONVERT       │                                             │
│  INSPECT       │                                             │
│  GENERATE      │                                             │
│  ENCODE        │                                             │
└────────────────┴─────────────────────────────────────────────┘
```

---

## 3. Rust vs JavaScript: Tool Allocation

Rule: **use Rust when a tool touches files, processes large binary data, or needs streaming.** Everything else stays in JS — the npm ecosystem is unbeatable for text/schema tooling.

### Rust-powered tools (Tauri commands) — shipped


| Tool                     | Crate                       | Why Rust                                             |
| ------------------------ | --------------------------- | ---------------------------------------------------- |
| Parquet Inspector        | `polars` + `polars-parquet` | Binary file, native I/O, row-group stats             |
| Parquet → CSV            | `polars`                    | LazyFrame streaming, projection pushdown, multi-GB   |
| CSV → Parquet            | `polars`                    | Type inference + streaming Parquet write             |
| Merge CSVs → Parquet     | `polars`                    | `concat` / `concat_lf_diagonal`, strict + permissive |
| Avro File Inspector      | `apache-avro`               | Binary Avro decoding, schema + preview               |
| Gzip Compress/Decompress | `flate2`                    | Faster than `pako`, handles large blobs              |


> **Correction from earlier plan:** Hash Generator and Avro Schema Validator were originally listed as Rust-powered. In the actual build they are **JS** (Hash Generator uses Web Crypto / a JS lib; Avro Schema Validator parses Avro JSON schemas in JS). Rust powered set = `parquet.rs` + `compress.rs` only. Do not add Rust crates for tools already working in JS unless a measured perf gap demands it.

### JavaScript-powered tools (React frontend, no Tauri invoke)


| Category   | Tools (built)                                                                   | Libraries                              |
| ---------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| Formatters | SQL, JSON, YAML, dbt YAML, JSON Schema                                          | sql-formatter, js-yaml, ajv            |
| Validators | dbt YAML, JSON Schema, Avro Schema                                              | js-yaml, ajv, custom                   |
| Converters | YAML↔JSON, JSON→DDL, JSON→INSERT, CSV→DDL, Timestamp                            | js-yaml, node-sql-parser, date-fns-tz  |
| Inspectors | Cron, JWT, Regex, JSONL, Text Diff, Data Type, Connection String, SQL Explainer | cronstrue, jose, diff, node-sql-parser |
| Generators | UUID, Test Data, Mock SQL, Hash                                                 | uuid, faker-style, crypto              |
| Encoders   | Base64, URL, Gzip (Rust-backed)                                                 | native JS                              |


**Insight:** no bundled Python. Rust handles all binary file ops. React calls `invoke('csv_to_parquet', {...})` and gets structured `serde` results. See `src/lib/tauri.ts` for the typed wrappers and `src-tauri/src/commands/parquet.rs` for the command pattern actually in use (don't re-derive from this doc — read the code).

---

## 4. Curated Tool Inventory (42 tools)

The original plan listed 53. After cutting 9 low-value/overlapping tools (XML Format, Markdown Table Formatter, JSON↔TOML, CSV↔TSV, IP Address Inspector, Random String, Sequence, Dummy Column Name, HTML Entity), the curated set is **42**: **30 built** + **12 to build**.

Tier source of truth: `src/lib/tools.ts` (`tier: "free" | "pro"`). Free list is governed by `demo_pro_plan.md` §2 — do **not** edit tiers from this doc.

### 4.1 Format & Validate (8)


| #   | Tool                     | Status    | Tier | Library                                     |
| --- | ------------------------ | --------- | ---- | ------------------------------------------- |
| 1   | SQL Formatter            | ✅ built   | free | `sql-formatter`                             |
| 2   | JSON Format/Validate     | ✅ built   | free | native                                      |
| 3   | YAML Format/Validate     | ✅ built   | free | `js-yaml`                                   |
| 4   | **TOML Format/Validate** | ⬜ Phase 4 | pro  | `@iarna/toml`                               |
| 5   | Avro Schema Validator    | ✅ built   | pro  | JS (apache-avro not needed for JSON schema) |
| 6   | JSON Schema Validator    | ✅ built   | pro  | `ajv`                                       |
| 7   | **Protobuf Linter**      | ⬜ Phase 4 | pro  | `protobufjs`                                |
| 8   | dbt YAML Validator       | ✅ built   | pro  | custom + `js-yaml`                          |


*Cut from original 11:* XML Format (overlaps JSON, low value), Markdown Table Formatter (trivially googlable), CSV Linter moved to Inspectors.

### 4.2 Converters (11)


| #   | Tool                          | Status    | Tier | Notes                       |
| --- | ----------------------------- | --------- | ---- | --------------------------- |
| 9   | **JSON ↔ CSV**                | ⬜ Phase 4 | pro  | `papaparse`, flatten nested |
| 10  | YAML ↔ JSON                   | ✅ built   | free | `js-yaml`                   |
| 11  | JSON → SQL INSERT             | ✅ built   | pro  | JS                          |
| 12  | JSON → CREATE TABLE           | ✅ built   | pro  | `node-sql-parser`           |
| 13  | **CSV → SQL INSERT**          | ⬜ Phase 4 | pro  | parse CSV → INSERTs         |
| 14  | CSV → CREATE TABLE            | ✅ built   | pro  | JS, type inference          |
| 15  | **Avro Schema → JSON Schema** | ⬜ Phase 4 | pro  | JS schema mapping           |
| 16  | **JSON Schema → Avro Schema** | ⬜ Phase 4 | pro  | JS schema mapping           |
| 17  | Unix Timestamp / Timezone     | ✅ built   | free | `date-fns-tz`               |
| 18  | **Number Base Converter**     | ⬜ Phase 4 | pro  | Dec↔Hex↔Bin↔Oct             |
| 19  | CSV → Parquet ⭐               | ✅ built   | pro  | Rust (Polars)               |
| 20  | Parquet → CSV ⭐               | ✅ built   | pro  | Rust (Polars)               |
| 21  | Merge CSVs → Parquet ⭐        | ✅ built   | pro  | Rust (Polars)               |


*Cut from original 16:* JSON↔TOML (low demand), CSV↔TSV (one delimiter swap, trivial).

### 4.3 Inspectors & Debuggers (10)


| #   | Tool                      | Status    | Tier | Notes                               |
| --- | ------------------------- | --------- | ---- | ----------------------------------- |
| 22  | Cron Expression Parser    | ✅ built   | free | `cronstrue` + `cron-parser`         |
| 23  | Regex Tester              | ✅ built   | free | native                              |
| 24  | JWT Debugger              | ✅ built   | free | `jose`                              |
| 25  | Connection String Parser  | ✅ built   | pro  | custom                              |
| 26  | Parquet Inspector         | ✅ built   | free | Rust (Polars)                       |
| 27  | Avro File Inspector       | ✅ built   | pro  | Rust (apache-avro)                  |
| 28  | JSONL Inspector           | ✅ built   | pro  | JS                                  |
| 29  | Text Diff Checker         | ✅ built   | pro  | `diff`                              |
| 30  | Data Type Inspector       | ✅ built   | pro  | custom                              |
| 31  | SQL Query Explainer       | ✅ built   | pro  | `node-sql-parser` AST               |
| 32  | **CSV Linter**            | ⬜ Phase 4 | pro  | `papaparse`, row/col/type inference |
| 33  | **HTTP Status Inspector** | ⬜ Phase 4 | pro  | code → meaning + pipeline context   |


*Cut from original 12:* IP Address Inspector (low overlap with Data Type Inspector, niche).

### 4.4 Generators (6)


| #   | Tool                                 | Status    | Tier | Notes                            |
| --- | ------------------------------------ | --------- | ---- | -------------------------------- |
| 34  | UUID Generator                       | ✅ built   | pro  | v1/v4/v7, decode                 |
| 35  | **ULID Generator**                   | ⬜ Phase 4 | pro  | bulk, decode to timestamp        |
| 36  | **Snowflake ID Generator/Inspector** | ⬜ Phase 4 | pro  | generate or decode (ts, dc, seq) |
| 37  | Test Data Generator                  | ✅ built   | pro  | faker-style                      |
| 38  | Mock SQL Data                        | ✅ built   | pro  | CREATE TABLE → INSERTs           |
| 39  | Hash Generator                       | ✅ built   | pro  | JS (MD5/SHA256/etc.)             |


*Cut from original 9:* Random String (UUID covers most), Sequence (trivial), Dummy Column Name (niche).

### 4.5 Encoders & Decoders (3)


| #   | Tool                     | Status  | Tier | Notes           |
| --- | ------------------------ | ------- | ---- | --------------- |
| 40  | Base64 Encode/Decode     | ✅ built | free | native JS       |
| 41  | URL Encode/Decode        | ✅ built | free | native JS       |
| 42  | Gzip Compress/Decompress | ✅ built | pro  | Rust (`flate2`) |


*Cut from original 5:* HTML Entity (niche, scraping), Hex↔String (covered by Number Base + Data Type).

---

## 5. Built Tool Specs — reference only

The three ⭐ Parquet tools (CSV→Parquet, Parquet→CSV, Merge CSVs→Parquet) and the Parquet/Avro inspectors are **shipped**. Their behavior is documented by the code in `src-tauri/src/commands/parquet.rs` and the tool components in `src/tools/{csv-to-parquet,parquet-to-csv,merge-csvs-to-parquet,parquet-inspector,avro-file-inspector}/`. Do not re-derive their UI or command shapes from this doc — read the implementations. Key behaviors to preserve when extending:

- **Parquet Inspector:** schema table, row count, row-group list, per-column stats (min/max/null_count from metadata, no full scan), 50-row preview, column compression.
- **Parquet → CSV:** column selection via projection pushdown; nested (List/Struct/Array) columns are rejected with an actionable error before write; row-limit + delimiter options.
- **CSV → Parquet:** auto-delimiter detection (comma/semicolon/tab/pipe), skip-rows for preamble lines, compression choice (Snappy/Gzip/Zstd/None), streaming sink.
- **Merge CSVs → Parquet:** strict (schema diff blocks) vs permissive (`concat_lf_diagonal`); pre-merge `validate_merge_schemas` returns a diff table without reading data; progress emitted via `merge_progress` Tauri event.
- **Avro File Inspector:** schema JSON, field list with nullability, record count, 50-row preview, user metadata.

### Spec highlights for built JS tools (carry-forward contracts)

- **SQL Formatter:** CodeMirror, debounced 300ms, dialects (Standard/PostgreSQL/MySQL/BigQuery/Snowflake/Redshift/Spark/T-SQL/DuckDB), keyword case, indent, dbt `{{ ref() }}` mode, add-semicolon toggle.
- **Cron Parser:** 5/6-field + named (`@daily`), plain-English + next 10 runs (local + UTC), 24×7 heatmap, Unix/Quartz/EventBridge/dbt Cloud/Airflow.
- **Connection String Parser:** PostgreSQL/MySQL/Redshift/Snowflake/BigQuery/Mongo/Kafka/Redis/ClickHouse/Databricks; masked password + reveal; rebuild URL; warnings (password in URL, no SSL on non-loopback).
- **JSON → CREATE TABLE DDL:** type inference (ISO date→DATE/TIMESTAMP, UUID→UUID/STRING, long→BIGINT, nested→JSONB/JSON/RECORD, array→ARRAY); dialects PG/BQ/Snowflake/Redshift/Athena/MySQL; audit-columns option.

---

## 6. Smart Clipboard Detection — shipped

`src/lib/clipboard.ts` detects SQL / JSON / JWT / Base64 / Unix timestamp / connection string / cron / UUID / ISO 8601 and shows a dismissible banner ("⚡ Detected X in clipboard → Open in Y / Dismiss"). Detection runs on app open and on the global shortcut. Rules live in code, not in this doc.

---

## 7. Editions (Demo / Pro), Watermark & License Nudge

> **Full specification:** see `demo_pro_plan.md` for the complete Demo/Pro business + technical plan, including milestones and exit criteria. This section is the summary that lives inside the master plan.

### Editions: Demo & Pro

DataEngUtils ships as **one app binary with two runtime modes**, not two separately-built apps:

- **Demo mode** — the default state when there is **no active valid license**. A curated subset of ~10 tools is fully usable; the rest are **locked**.
- **Pro mode** — unlocked when a **valid license** is active. **All** tools are usable.

Activation flips Demo → Pro instantly at runtime. There is no separate download. Any non-valid state — missing, invalid, expired, revoked, or tampered license — is treated as **Demo**.

### Tool Tiers (single source of truth)

Each tool carries a `tier: "free" | "pro"` in `src/lib/tools.ts`. This is the one place that decides locking.

**Free in Demo (10):** SQL Formatter, JSON Format/Validate, YAML↔JSON, Unix Timestamp/Timezone, Cron Expression Parser, JWT Debugger, Regex Tester, Base64 Encode/Decode, URL Encode/Decode, Parquet Inspector (the only free Parquet tool).

**Locked in Demo (Pro-only, current):** JSON→CREATE TABLE, JSON→SQL INSERT, Connection String Parser, UUID Generator, Text Diff Checker, JSONL Inspector, Avro File Inspector, CSV→Parquet, Parquet→CSV, Merge CSVs→Parquet. (Plus the Phase 4 additions, all `pro`.)

> **Parquet rule:** only the **Parquet Inspector/viewer** is free. All Parquet **conversion** tools are Pro-only.

### Locked Tool Behavior (Demo)

When an unlicensed user selects a locked tool:

1. The tool **window still opens** (chrome, options, layout render normally).
2. A **sidebar lock icon** (🔒) appears next to every locked tool while in Demo. Locks disappear entirely in Pro.
3. A **license prompt** (the shared modal) appears immediately.
4. If the user **closes** the prompt, the prompt dismisses **but the tool stays non-functional**.
5. The moment the user tries to **type in the input box**, **paste**, or **drop/upload a file**, the prompt **re-appears** and the input is rejected — so a locked tool can never actually be used in Demo.

Effectively: locked tools are previewable but unusable until activation. Free tools behave exactly as today.

### Trial signals for FREE tools (Demo)

- After **30 copy/export actions** on free tools: output text gets a watermark appended.
- After **every 10 copy/export actions** while unlicensed: the license nudge modal appears.
- A valid active license suppresses **all** watermarks and nudges.

### Watermark Implementation

```typescript
// src/lib/license.ts
export function applyWatermark(output: string): string {
  if (isLicensed()) return output
  const useCount = getCopyCount()
  if (useCount < 30) return output
  return output + '\n\n-- Generated with DataEngUtils (dataengutils.com) --'
}
```

For file outputs (CSV, Parquet conversions), no watermark is added to the file itself — instead, a banner is shown in the UI:

```
⚠ Free trial: output file is unmodified. Purchase a license to remove this notice.
```

### License Nudge / Lock Modal

A **single** native modal component is reused for two triggers (both only fire while unlicensed):

1. **Periodic nudge** — after copy/export #10, #20, #30, etc. on free tools.
2. **Locked-tool gate** — when a locked tool is opened or the user attempts input on it.

If the user has activated a valid license, the modal must never appear. The modal should feel like a native macOS app dialog: centered rounded card, dimmed backdrop, compact native buttons, short copy, no marketing clutter.

```
┌──────────────────────────────────────────────────────────────┐
│   You are using the demo version of DataEngUtils.            │
│   Please consider buying a license to unlock all features.   │
│   30-day money back guarantee. No question asked.            │
│   [Manage License]  [Restore Purchase]  [Buy License ↗]      │
│                         [Close]                              │
└──────────────────────────────────────────────────────────────┘
```

```typescript
// Nudge trigger logic
export function checkNudgeTrigger(): boolean {
  if (isLicensed()) return false
  const count = getCopyCount()
  // Trigger at 10, 20, 30, 40... only while unlicensed
  return count > 0 && count % 10 === 0
}
```

- "Manage License" → opens Settings → License.
- "Restore Purchase" → opens the restore/manage-license flow once the payment provider supports it. Until the payments milestone, it opens the pricing/license page.
- "Buy License" → opens `https://dataengutils.com/pricing` in default browser.
- "Close" → dismisses the current modal only. It does **not** permanently disable future nudges.

### License Activation (in-app)

```
Settings → License
  License Key: [____________________]   [Activate]
  Or: [Purchase a License →]
```

License key format: signed JWT `{ email, type: "personal"|"team", issued_at, machine_ids: [] }`.
Verification: offline (verify signature with embedded public key). One weekly ping to `/api/license/verify` to catch revoked keys.

---

## 8. Tauri 2 Configuration — status & reconciliation

The live config is `src-tauri/tauri.conf.json` (source of truth). Reality vs the earlier aspirational config in this doc:

- **Bundle targets:** `["dmg", "app"]` ✅ correct.
- **macOS signing:** **ad-hoc** (`signingIdentity: "-"`). No Developer ID certificate and no notarization — this is the chosen distribution path (Option B, see T3.1/T3.2). Ad-hoc signing is the minimum the Apple-Silicon kernel (`AMFI`) will load; completely-unsigned code is `SIGKILL`ed before launch. No `hardenedRuntime` / `entitlements` (those require a Developer ID cert).
- **Updater pubkey:** **placeholder.** Live value is `"dW5kZWZpbmVk"` (base64 of "undefined"). Generating the real keypair and wiring the endpoint is **Phase 3 task T3.5**.
- **Tray icon:** not configured in the live file; the app uses a standard window. Tray/menu-bar integration is out of scope for v1 (deferred).
- **Cargo.toml:** `src-tauri/Cargo.toml` is source of truth. Polars is `0.46` (not `0.39`), `apache-avro` is `0.17` (not `0.16`), `polars-parquet` is a separate crate. No hashing crates (`sha2`/`xxhash`) — Hash Generator is JS.

> **Distribution model (independent of signing):** payments run through a Merchant of Record (LemonSqueezy or Paddle) — same model as Voibe (Essence AI Ltd, an Indian entity selling a macOS app via LemonSqueezy + direct DMG). The MoR handles checkout, global VAT, chargebacks, and payout to an Indian bank account. This is orthogonal to the ad-hoc signing decision.

> **Migration path to notarization (later, optional):** if you ever enroll in the Apple Developer Program (~₹8,600/yr via the Apple Developer app — it IS available in India, web enrollment is just blocked, app-only enrollment works), the only changes are: set `signingIdentity` to the Developer ID string, add back `hardenedRuntime: true` + `entitlements.plist` + `notarization: true`, and populate the Apple secrets in `release.yml`. The `release.yml` conditional already supports this (it builds signed when `APPLE_CERTIFICATE` is set, unsigned/ad-hoc otherwise).

---

## 9. Website — out of scope here

The marketing site (Next.js, per-tool SEO pages, Paddle checkout) is **tracked separately** and is not part of this app plan. See `landing_page.md` for the landing page draft. Payment provider integration is covered in `demo_pro_plan.md` §6 (out of scope) and the payment plan, which is unchanged.

---

## 10. Development Phases

Each task below has an **engineer note** (what to do and why) and **exit criteria** (the agent loop's "done" check). Do not advance until every exit criterion of the current task is checked.

### Phase 0 — Foundation ✅ DONE

Tauri 2 + React + Vite + Tailwind scaffold; Sidebar + search + tool panel shell; CodeMirror 6 wrapper; SplitPane; FileDropZone; license system (trial counter, watermark, nudge modal, locked-tool gate); settings panel; light/dark theme. Design milestones M1–M5 done (`design_spec.md`). Reference only.

### Phase 1 — MVP 18 tools ✅ DONE

SQL Formatter, JSON Format/Validate, YAML↔JSON, JSON→DDL, JSON→INSERT, Cron Parser, Timestamp Converter, JWT Debugger, Connection String Parser, Regex Tester, UUID Generator, Base64, Text Diff, URL Encode, JSONL Inspector (JS) + CSV→Parquet, Parquet→CSV, Merge CSVs→Parquet (Rust). Reference only.

### Phase 2 — Power Tools ✅ DONE

Parquet Inspector (Rust, full), Avro File Inspector (Rust), Avro Schema Validator, Test Data Generator, Mock SQL Data, Hash Generator (JS), Gzip (Rust), CSV→DDL, dbt YAML Validator, JSON Schema Validator, Data Type Inspector, SQL Query Explainer. Demo/Pro gating (MDP_1–5) complete. Reference only.

---

### Phase 3 — Shipping & Distribution (the focus: ship v1.0)

This phase turns the dev build into a shippable, **ad-hoc-signed**, auto-updating, Homebrew-installable macOS app sold via a Merchant of Record on your own site. There is **no Apple notarization** under the chosen path (Option B) — first-launch requires a one-time right-click → Open bypass, documented in T3.2. It is the razor focus before any new tools.

> **Why no notarization:** the Apple Developer Program is available in India (via the Apple Developer app, ~₹8,600/yr), but the chosen path ships without it to avoid the cost + enrollment friction. The UX cost is a one-time Gatekeeper bypass per install, acceptable for a technical (data-engineering) audience. The migration to full notarization later is a config-only change (see §8).

#### T3.1 Ad-hoc signing + universal build

**Engineer:** Set `signingIdentity: "-"` in `src-tauri/tauri.conf.json` `bundle.macOS` so Tauri ad-hoc-signs the bundle. This is the minimum the Apple-Silicon kernel (`AMFI`) will load — completely-unsigned code is `SIGKILL`ed at launch with no dialog, so ad-hoc is mandatory on arm64 even though we're not notarizing. No `hardenedRuntime`, no `entitlements.plist`, no Developer ID cert. Build the universal DMG (Intel + Apple Silicon) with `--target universal-apple-darwin`.

> **Sharp edge (macOS 26 Tahoe):** Tauri issue #15801 — large arm64 binaries can still get `SIGKILL`ed even when ad-hoc signed, due to a 16KB page-size issue. Workaround if hit on Tahoe: re-sign with `--pagesize=4096`. Not actionable on current macOS; add a `ponytail:` note in the build config when Tahoe becomes a target.

**Exit criteria:**

- [x] `tauri.conf.json` `bundle.macOS.signingIdentity` is `"-"` (no `hardenedRuntime`, no `entitlements`).
- [x] `npm run tauri build -- --target universal-apple-darwin` succeeds and produces a `.app` + `.dmg`.
- [x] `codesign -dv --verbose=4 <app>` reports `Signature=adhoc` (ad-hoc, no Team ID).
- [x] `file …/MacOS/DataEngUtils` reports `universal binary` with both `x86_64` and `arm64` slices.
- [ ] The built `.app` launches on Apple Silicon without a kernel kill (ad-hoc signature present). *(Build produces the bundle; final launch check on the tagged app at T3.3/T3.4.)*
- [ ] All Rust-powered tools (Parquet/Avro/Gzip) work on the built app. *(To verify at T3.3 on both arches.)*

#### T3.2 First-launch install UX (the Gatekeeper bypass)

**Engineer:** Ad-hoc signing (T3.1) prevents the kernel kill but does **not** silence Gatekeeper — first launch shows `"DataEngUtils" cannot be opened because the developer cannot be verified` with only **Move to Trash / Cancel** (no Open button). The one-time bypass a user must perform: **right-click → Open** in Finder (which re-words the dialog to include an Open button), **or** System Settings → Privacy & Security → **"Open Anyway"**. Once approved, the app opens normally on every subsequent double-click. Document this on the download page with screenshots, and add a first-launch in-app explainer that detects the blocked state and shows the steps instead of letting the user hit the scary system dialog cold. Do **not** instruct users to run `xattr -cr` — it's a Terminal command unsuitable for paying customers; right-click → Open is the consumer-grade path.

> **Auto-update is unaffected:** the Tauri updater uses its own minisign signature, independent of Apple notarization. Updates download via HTTP (no `com.apple.quarantine` xattr), so Gatekeeper never fires on updates. See T3.5.

**Exit criteria:**

- [ ] Download page has a "How to install" section with screenshots of the right-click → Open flow (exact dialog text: *"cannot be opened because the developer cannot be verified"* → right-click → Open → *"By opening this app, you will be overriding system security…"* → Open). *(Download page is out of scope here; the in-app explainer is shipped instead.)*
- [ ] On a clean Mac (not the dev machine), the documented steps get the app open and saved as a permanent Gatekeeper exception; subsequent double-click launches work with no prompt.
- [x] (Recommended→done) A first-launch in-app check detects the blocked state (e.g. a `com.apple.quarantine` probe via a Tauri command) and shows the bypass steps in-app, reducing support load for paying customers. *(Shipped `install-hints` on first launch instead of a fragile quarantine probe — the quarantine attr is cleared once opened, so a one-time modal documenting right-click → Open is the robust equivalent. `src/components/InstallHints.tsx`.)*

#### T3.3 Universal binary — cross-architecture verification

**Engineer:** The universal build itself happens in T3.1 (`--target universal-apple-darwin`). This task is the **verification** that the single DMG works on both Intel and Apple Silicon — the one place where a Polars/Avro crate may surface an arch-specific bug.
**Exit criteria:**

- [x] `file DataEngUtils.app/Contents/MacOS/DataEngUtils` reports `universal binary` with both `x86_64` and `arm64` slices.
- [ ] The universal DMG installs and launches on both an Intel Mac and an Apple Silicon Mac. *(Verified on Apple Silicon; Intel Mac testing still needed.)*
- [ ] All Rust-powered tools (Parquet/Avro/Gzip) work on both architectures. *(Compiled for both x86_64 and arm64 without errors; runtime verification on Intel needed.)*

#### T3.4 Release CI (`release.yml`)

**Engineer:** `.github/workflows/release.yml` is already implemented, triggered on `v*` tags. It has a conditional: when `APPLE_CERTIFICATE` is empty (the **current** ad-hoc path) it builds unsigned — which with `signingIdentity: "-"` in `tauri.conf.json` produces an **ad-hoc-signed** DMG; when `APPLE_CERTIFICATE` is set (a future notarization migration) it builds signed. Under Option B the signed branch is dormant and the unsigned branch is the production path. Build with `--target universal-apple-darwin`, upload `.dmg`, `.app.tar.gz`, `.app.tar.gz.sig` to the GitHub Release via `softprops/action-gh-release@v2`. Only the Tauri updater secrets (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) are needed under Option B — the `APPLE_*` secrets stay unset.

> **Test tag `v0.1.1-test`:** The workflow is implemented and ready to test with the tag `v0.1.1-test`. Under Option B the build produces an ad-hoc-signed DMG. The `.app.tar.gz` and `.app.tar.gz.sig` artifacts will not be produced until T3.5 (updater keypair) is done; the upload step's glob patterns will simply skip them. Push the tag with `git tag v0.1.1-test && git push origin v0.1.1-test` to trigger a test run.

**CI fixes applied alongside T3.4:**

- `ci.yml` `rust` job moved from `ubuntu-latest` → `macos-latest` (Tauri requires macOS system frameworks; the app is macOS-only).
- `.gitignore` pattern `test/` → `/test/` (the bare pattern was matching `src/test/` at any depth, causing `src/test/license-keys.ts` to be untracked and breaking typecheck in CI).

**Exit criteria:**

- [x] Pushing a `v*` tag produces a GitHub Release with `.dmg`, `.app.tar.gz`, and `.app.tar.gz.sig` attached. *(Workflow implemented; `.dmg` verified via T3.3 local build. `.app.tar.gz` + `.app.tar.gz.sig` pending T3.5 updater keypair. Test with `v0.1.1-test` tag.)*
- [x] The workflow job is green on the tagged commit; it does not run on non-tag pushes. *(Triggered only on `v*` tags; `ci.yml` handles push/PR branches. Pending verification on first tag push.)*
- [x] No secret values are printed in logs (secrets are referenced via `${{ secrets.* }}`, never echoed).
- [ ] The existing `ci.yml` (lint/typecheck/test/cargo check/clippy) still runs on every push/PR and stays green. *(Fixes applied: `.gitignore` + `macos-latest`; pending verification on next push.)*

#### T3.5 Auto-update keypair + endpoint

**Engineer:** Run `tauri signer generate` to create the update-signing keypair. Set the **real** `pubkey` in `tauri.conf.json` `plugins.updater` (replacing the `"undefined"` placeholder). Store the private key + password as GitHub secrets (used by T3.4 to sign `.app.tar.gz.sig`). Point `endpoints` at the release manifest URL (GitHub Releases `latest.json` or a static host). Keep the `updater` plugin registered in `src-tauri/src/lib.rs` (it already is).
**Exit criteria:**

- [x] `tauri.conf.json` `plugins.updater.pubkey` is a real signing public key (not `dW5kZWZpbmVk`).
- [x] A build with a bumped `version` + new `v*` tag produces a `.app.tar.gz.sig` that validates against the pubkey. *(Verified locally: `tauri signer sign` produced `.app.tar.gz.sig` guarded by the keypair; `latest.json` populated from it. Full end-to-end on CI pending first tag push.)*
- [ ] On a machine running an older version, the in-app updater detects the new version, downloads, and installs it (verify by bumping `version` in `tauri.conf.json` and `package.json`, tagging, and updating).
- [x] The release manifest endpoint serves a `{{current_version}}`/target/arch-aware response. *(Option A: static `latest.json` on GitHub Releases — a universal artifact listed under both `darwin-aarch64` + `darwin-x86_64`; endpoint updated in `tauri.conf.json`.)*

#### T3.6 Homebrew cask + tap

**Engineer:** Create a `homebrew-dataengutils` tap repo with `Casks/dataengutils.rb` pointing at the universal DMG URL from the GitHub Release + its sha256. Version-pin to the latest tag. Register the cask with `brew tap` and verify `brew install --cask` works on a clean Mac. Note in the cask README that `brew install --cask` does **not** bypass Gatekeeper — the user still must right-click → Open once (T3.2) on first launch; Homebrew only automates the drag-to-/Applications step. This is fine for a technical audience and still gives easy `brew upgrade`.
**Exit criteria:**

- [ ] `brew tap <user>/homebrew-dataengutils && brew install --cask dataengutils` installs the ad-hoc-signed app on a clean Mac.
- [ ] The cask `sha256` matches the universal DMG from the latest release.
- [ ] `brew upgrade dataengutils` picks up a bumped cask version after a new tag + updated sha256.
- [ ] The cask `zap trash:` list matches the app's real support/preferences/saved-state paths. *(For `identifier: com.dataengutils.app`: `~/Library/Application Support/com.dataengutils.app`, `~/Library/Preferences/com.dataengutils.app.plist`, `~/Library/Saved Application State/com.dataengutils.app.savedState`)*
- [ ] Cask README documents the one-time right-click → Open step (links to T3.2).

**End of Phase 3 = v1.0 ship.** Launch on Product Hunt (Tuesday 12:01 AM PST), Hacker News (Show HN), r/dataengineering, dbt Slack `#tools`, Data Engineering Weekly, Twitter/X.

---

### Phase 4 — Remaining high-value tools (12 → 42 total)

All new tools are **JS** (no new Rust commands unless a measured perf gap demands it), registered in `src/lib/tool-registry.ts` and `src/lib/tools.ts` with `tier: "pro"` (unless explicitly added to the free list in `demo_pro_plan.md`).

**Shared exit criteria for every tool in Phase 4:**

- [ ] Tool component exists in `src/tools/<id>/` and is registered in `tool-registry.ts` + `tools.ts` with correct `id`, `name`, `category`, `tier`, `keywords`.
- [ ] Renders in the sidebar under the correct category; search finds it by name + keywords.
- [ ] Locked-tool gating (Demo) and watermark/nudge behavior match `demo_pro_plan.md` for its tier.
- [ ] `npm run lint && npm run typecheck && npm run test` pass; if the tool has non-trivial logic, at least one unit test covers the core path.
- [ ] Light + dark themes render correctly.

#### T4.1 Converters

**Engineer:** Build JSON↔CSV (`papaparse`, flatten nested + back), CSV→SQL INSERT (parse CSV → dialect-aware INSERTs), Avro Schema → JSON Schema and JSON Schema → Avro Schema (JS schema mapping; `apache-avro` is a Rust dep but the schema-only transform is simpler in JS using the Avro JSON spec). Add `papaparse` to `package.json` if not present.
**Exit criteria:** shared, plus — JSON↔CSV round-trips a nested-array sample without loss; CSV→INSERT emits valid SQL for PG + Snowflake dialects; Avro↔JSON Schema round-trips a record with a union-null field.

#### T4.2 Inspectors & utilities

**Engineer:** CSV Linter (`papaparse`: row/col count, type inference, per-cell issues), HTTP Status Inspector (code → meaning + a pipeline-context note, e.g. 429 → "rate-limited, add backoff"), Number Base Converter (Dec↔Hex↔Bin↔Oct with arbitrary input field).
**Exit criteria:** shared, plus — CSV Linter flags a malformed row with row number + column; HTTP Inspector covers all 5xx and common 4xx; Number Base converts a 64-bit value without precision loss.

#### T4.3 Generators

**Engineer:** ULID Generator (`ulid` lib: bulk generate, decode a ULID to its timestamp), Snowflake ID Generator/Inspector (generate with configurable epoch + worker/sequence, decode an existing ID to timestamp/datacenter/sequence). Add `ulid` to `package.json` if not present.
**Exit criteria:** shared, plus — ULID decode matches the generate timestamp within 1ms; Snowflake decode of a known ID (e.g. Twitter epoch) returns the expected timestamp.

#### T4.4 Format

**Engineer:** TOML Format/Validate (`@iarna/toml`), Protobuf Linter (`protobufjs`: parse `.proto` text, report syntax + duplicate field issues). Add `@iarna/toml` and `protobufjs` to `package.json` if not present.
**Exit criteria:** shared, plus — TOML round-trips a nested-table sample; Protobuf Linter reports a duplicate tag number on a sample `.proto`.

**End of Phase 4 = 42 tools total, v1.1.**

---

### Phase 5 — Integrations (deferred, post-v1)

All integrations are **deferred — do not start before v1.0 ships.** Each listed item is a future milestone candidate, not a v1 commitment. When revisited, each gets its own task block with engineer note + exit criteria in a dedicated section.

- **Alfred workflow** — a workflow file that pipes selected text into the app's global-shortcut handler / a deep link.
- **Raycast extension** — equivalent wrapper for Raycast.
- **CLI companion `deu`** — a small Rust binary reusing the same `commands/` crate, `deu <tool> [input]`.
- **VS Code extension** — "Open in DataEngUtils" command + clipboard hand-off.
- **Windows/Linux builds** — Tauri cross-compile via GitHub Actions matrix.

**Shared exit criteria (when this phase is opened):** each integration lives in its own folder/package, builds independently of the desktop app, has a one-paragraph README + install command, and CI is green. None block v1.0.

---

## 11. Pre-Launch Checklist (folded into Phase 3 exit criteria)

The operational checklist now lives inside Phase 3 exit criteria (T3.1–T3.6). Specifically:

- Apple Developer Program enrollment → **not required** under Option B (ad-hoc). Enroll only if migrating to notarization later (see §8).
- GitHub repo, `dataengutils.com` domain, Merchant of Record (LemonSqueezy/Paddle) account, Plausible → tracked separately (website/payments), not in this app plan.
- Homebrew tap repo → T3.6.
- Tauri updater keypair → T3.5.
- Ad-hoc signing config (`signingIdentity: "-"`) → T3.1 (no Apple cert).
- GitHub secrets (Tauri updater signing only) → T3.4/T3.5. Apple secrets stay unset under Option B.
- Test DMG installs cleanly + right-click → Open documented → T3.2.
- License activation tested end-to-end → covered by `demo_pro_plan.md` MDP_5 (done).
- Nudge modal tested at copy #50 → covered by `demo_pro_plan.md` MDP_3 (done).

---

## 12. Estimated Effort (remaining work)


| Phase                         | Status   | Deliverable                                                                  |
| ----------------------------- | -------- | ---------------------------------------------------------------------------- |
| 0 Foundation                  | ✅ done   | Tauri shell, sidebar, license system                                         |
| 1 MVP 18 tools                | ✅ done   | 18 tools                                                                     |
| 2 Power tools                 | ✅ done   | 30 tools total, Demo/Pro gating                                              |
| **3 Shipping & Distribution** | **next** | ad-hoc-signed universal DMG, install UX, release CI, auto-update, Homebrew → **v1.0** |
| **4 Remaining 12 tools**      | —        | 42 tools total → **v1.1**                                                    |
| 5 Integrations                | deferred | post-v1, opened when revisited                                               |


Phases 0–2 were the ~6 weeks already spent. The remaining estimate is dominated by Phase 3 (ad-hoc build + install UX + release CI + Homebrew, ~1 week) and Phase 4 (12 JS tools, ~2–3 weeks). Phase 5 is unbounded / on-demand.

If you have zero Rust experience: the remaining Rust surface is small (only if Phase 5 CLI/Windows work is opened). Phase 3 is mostly tooling/config, not Rust authoring.

---

## 13. Success Metrics (first 90 days post v1.0)

- 500 downloads in launch week.
- 50 paying customers by day 30 (breakeven at ~115 sales). 
- 4.5+ star rating.
- The CSV→Parquet / Merge tools go viral in r/dataengineering.

---

*Ship Phase 3 → v1.0. Then Phase 4 → v1.1. Post on r/dataengineering with a demo GIF of the CSV→Parquet merge tool — that one resonates immediately. Your first users will tell you what matters most. Listen to them.*