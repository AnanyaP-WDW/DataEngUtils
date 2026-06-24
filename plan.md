# DataEngUtils — Implementation Plan v2
**All-in-one Toolbox for Data Engineers**
_Revised: Tauri + React + Rust backend. Solo-engineer implementation guide._

---

## 0. Vision & Positioning

DataEngUtils solves the "stop pasting production data into random websites" problem — built specifically for data engineers who juggle SQL, Parquet files, Avro schemas, Cron expressions, connection strings, and pipeline timestamps every single day.

**One-sentence pitch:**
> _"The native macOS toolkit that lives in your menu bar — built for data engineers. Format SQL, inspect Parquet, convert CSVs to Parquet, debug Cron schedules, and decode connection strings — all offline, all fast."_

**Why not DevUtils:** DevUtils is horizontal (web/backend devs). DataEngUtils is vertical — SQL-first, schema-centric, Parquet/Avro/Polars-powered. It speaks the language of dbt, Kafka, Airflow, Snowflake, and BigQuery.

---

## 1. Technology Stack

| Layer | Choice | Reason |
|---|---|---|
| Desktop framework | **Tauri 2** | Native WebView, ~10MB bundle (vs Electron's ~150MB), ~50MB RAM (vs ~300MB), Rust backend, proper macOS integration |
| Frontend | **React 18 + TypeScript + Vite** | Best ecosystem for UI, same as before — Tauri is framework-agnostic |
| Styling | **Tailwind CSS v4** | Utility-first, fast iteration |
| Code editor | **CodeMirror 6** | SQL/JSON/YAML syntax highlighting, themes, line numbers |
| Backend compute | **Rust** (via Tauri commands) | File-heavy tools: Parquet, CSV, Avro, compression. Replaces bundled Python entirely |
| Data processing | **Polars** (Rust crate) | Handles Parquet↔CSV conversions, merge operations, works on files that don't fit in memory |
| Parquet I/O | **parquet2** or Polars' built-in | Read/write Parquet files natively in Rust |
| Avro I/O | **apache-avro** (Rust crate) | Read/write Avro files natively in Rust |
| Text tools | **npm ecosystem** (stays in JS) | sql-formatter, js-yaml, ajv, cronstrue — best-in-class, no perf concern |
| Licensing | **Paddle** | Handles VAT globally, webhooks for license activation, team licenses |
| Website | **Next.js 14 + Tailwind** | App Router, fast SEO, per-tool pages |
| Analytics | **Plausible** | Privacy-friendly, no GDPR banner needed |
| Auto-update | **Tauri updater plugin** | Built-in, signs updates, checks GitHub Releases |

### Why Tauri over Electron (the honest tradeoff)

| Factor | Tauri | Electron |
|---|---|---|
| Bundle size | ~10MB DMG | ~150MB DMG |
| RAM usage | ~50MB | ~200–350MB |
| Startup speed | ~0.3s | ~1–2s |
| Python needed | No (Rust handles files) | Yes (for Parquet/Avro) |
| npm ecosystem | Full (WebView runs JS) | Full |
| Rust knowledge required | Yes — backend commands | No |
| WebView consistency | System WKWebView (macOS 12+) | Bundled Chromium |
| Cross-platform | macOS, Windows, Linux | macOS, Windows, Linux |

**Bottom line:** Tauri eliminates the bundled-Python hack entirely. Rust handles all file I/O. The React frontend is identical to what you'd write for Electron. The learning curve is Rust — but for this app, the Rust side is primarily calling Polars/parquet2 APIs, which is well-documented. If you have zero Rust experience, budget 1 extra week to learn the basics before starting.

---

## 2. App Architecture

```
dataengutils/
├── src-tauri/                    # Rust backend
│   ├── Cargo.toml                # Rust dependencies
│   ├── tauri.conf.json           # App config, bundle, permissions
│   ├── capabilities/
│   │   └── default.json          # Tauri 2 permission system
│   └── src/
│       ├── main.rs               # Entry point
│       ├── lib.rs                # Register all Tauri commands
│       └── commands/             # One file per Rust-powered tool
│           ├── parquet.rs        # inspect, to_csv, from_csv, merge_csvs
│           ├── avro.rs           # inspect_file, validate_schema
│           ├── hash.rs           # md5, sha256, xxhash, murmur
│           └── compress.rs       # gzip compress/decompress
│
├── src/                          # React frontend (identical to Electron approach)
│   ├── App.tsx                   # Root: sidebar + tool panel layout
│   ├── tools/                    # One folder per tool
│   │   ├── sql-formatter/
│   │   │   ├── index.tsx
│   │   │   └── config.ts         # dialect options, defaults
│   │   ├── parquet-inspector/
│   │   │   ├── index.tsx
│   │   │   └── types.ts
│   │   ├── csv-to-parquet/
│   │   ├── parquet-to-csv/
│   │   ├── merge-csvs-to-parquet/
│   │   ├── cron-parser/
│   │   ├── json-formatter/
│   │   ├── connection-string-parser/
│   │   └── ... (one folder per tool)
│   ├── components/
│   │   ├── Editor.tsx            # CodeMirror 6 wrapper
│   │   ├── Sidebar.tsx           # Tool list + search + recent
│   │   ├── SplitPane.tsx         # Resizable input/output
│   │   ├── FileDropZone.tsx      # Drag-and-drop for file tools
│   │   ├── CopyButton.tsx
│   │   ├── WatermarkBanner.tsx   # Free trial overlay on copy output
│   │   └── LicenseNudge.tsx      # Scheduled popup (see Section 8)
│   ├── lib/
│   │   ├── tauri.ts              # Typed wrappers around invoke()
│   │   ├── clipboard.ts          # Smart detection logic
│   │   ├── history.ts            # Recent inputs (Tauri store plugin)
│   │   ├── license.ts            # License state, trial tracking
│   │   └── settings.ts           # User preferences
│   └── styles/
│       └── theme.css             # CSS variables: light/dark
│
├── package.json
└── vite.config.ts
```

### Main Window Layout

```
┌──────────────────────────────────────────────────────────────┐
│  DataEngUtils          🔍 Search tools...          ⚙  ☀/🌙  │
├────────────────┬─────────────────────────────────────────────┤
│                │                                             │
│  FORMAT        │  SQL Formatter                        [Pro] │
│  ▶ SQL         │  ─────────────────────────────────────────  │
│  ▶ JSON        │  Dialect: [PostgreSQL ▼]  Indent: [4sp ▼]  │
│  ▶ YAML        │  Keywords: [UPPERCASE ▼]                    │
│  ▶ TOML        │                                             │
│  ▶ Avro Schema │  ┌─ INPUT ──────────────────────────────┐  │
│  ▶ dbt YAML    │  │ select * from orders                 │  │
│                │  │ where status='pending' and            │  │
│  CONVERT       │  │ created_at > '2024-01-01'             │  │
│  ▶ JSON↔CSV    │  └──────────────────────────────────────┘  │
│  ▶ JSON↔YAML   │                                             │
│  ▶ JSON→DDL    │  ┌─ OUTPUT ─────────────────────────────┐  │
│  ▶ CSV→Parquet │  │ SELECT                               │  │
│  ▶ Parquet→CSV │  │   *                                  │  │
│  ▶ Merge CSVs  │  │ FROM orders                          │  │
│                │  │ WHERE                                │  │
│  INSPECT       │  │   status = 'pending'                 │  │
│  ▶ Parquet     │  │   AND created_at > '2024-01-01'      │  │
│  ▶ Cron        │  └──────────────────────────────────────┘  │
│  ▶ Timestamp   │                     [Copy Output] [Clear]   │
│  ▶ JWT         │                                             │
│  ▶ Conn String │                                             │
│                │                                             │
│  GENERATE      │                                             │
│  ▶ UUID        │                                             │
│  ▶ Test Data   │                                             │
│  ▶ Hash        │                                             │
│                │                                             │
│  ENCODE        │                                             │
│  ▶ Base64      │                                             │
│  ▶ URL         │                                             │
│  ▶ Gzip        │                                             │
└────────────────┴─────────────────────────────────────────────┘
```

---

## 3. Rust vs JavaScript: Tool Allocation Decision

This is the most important architectural decision. The rule: **use Rust when a tool touches files, processes large binary data, or replaces what was previously Python.** Keep everything else in JavaScript — the npm ecosystem is unbeatable for text/schema tooling.

### Rust-powered Tools (Tauri commands)

| Tool | Rust Crates | Why Rust |
|---|---|---|
| Parquet Inspector | `parquet` (apache arrow2) | Binary file format, needs native I/O |
| Parquet → CSV | `polars` | LazyFrame streaming, handles multi-GB files |
| CSV → Parquet | `polars` | Type inference + Parquet write, streaming |
| Merge CSVs → Parquet | `polars` | LazyFrame concat, memory-efficient |
| Avro File Inspector | `apache-avro` | Binary Avro decoding |
| Avro Schema Validator | `apache-avro` | Schema parsing in Rust |
| Hash Generator | `sha2`, `md5`, `xxhash`, `murmur3` | 10–100× faster than JS for large inputs |
| Gzip Compress/Decompress | `flate2` | Faster than `pako` (JS), handles large blobs |

### JavaScript-powered Tools (React frontend, no Tauri invoke needed)

| Category | Tools | Libraries |
|---|---|---|
| Formatters | SQL, JSON, YAML, TOML, XML | sql-formatter, js-yaml, @iarna/toml, fast-xml-parser |
| Validators | JSON Schema, dbt YAML, Protobuf linter, CSV Linter | ajv, protobufjs, papaparse |
| Converters | JSON↔CSV, JSON↔YAML, JSON↔TOML, CSV↔TSV | papaparse, js-yaml |
| SQL tools | JSON→DDL, CSV→DDL, JSON→INSERT, CSV→INSERT, SQL Explainer | node-sql-parser, custom |
| Inspectors | Cron, JWT, Regex, JSONL, Text Diff, Data Type, Connection String | cronstrue, jose, diff |
| Time tools | Unix Timestamp, ISO 8601/Timezone | date-fns, date-fns-tz |
| Generators | UUID, ULID, Test Data, Mock SQL, Sequences, Snowflake ID | uuid, ulid, @faker-js/faker |
| Encoders | Base64, URL, HTML Entity, Hex↔String | native JS, he |
| Other | Number Base Converter, Markdown Table, HTTP Status, IP Inspector | custom |

**Insight:** This clean split means you never need bundled Python. Rust handles all binary file operations natively with better performance than Python + pyarrow. The React UI calls `invoke('parquet_to_csv', { input_path, output_path })` and gets back structured results.

### Rust command interface pattern

```rust
// src-tauri/src/commands/parquet.rs
use polars::prelude::*;
use serde::{Deserialize, Serialize};
use tauri::command;

#[derive(Serialize)]
pub struct ParquetMeta {
    row_count: usize,
    schema: Vec<FieldInfo>,
    row_groups: usize,
    compression: String,
    preview_rows: Vec<serde_json::Value>,
}

#[derive(Serialize)]
pub struct FieldInfo {
    name: String,
    dtype: String,
    nullable: bool,
}

#[command]
pub async fn inspect_parquet(file_path: String) -> Result<ParquetMeta, String> {
    let df = LazyFrame::scan_parquet(&file_path, ScanArgsParquet::default())
        .map_err(|e| e.to_string())?
        .limit(50)
        .collect()
        .map_err(|e| e.to_string())?;
    
    // Build schema info, row count, preview...
    Ok(ParquetMeta { ... })
}

#[command]
pub async fn parquet_to_csv(input_path: String, output_path: String) -> Result<String, String> {
    let lf = LazyFrame::scan_parquet(&input_path, ScanArgsParquet::default())
        .map_err(|e| e.to_string())?;
    
    CsvWriter::new(std::fs::File::create(&output_path).map_err(|e| e.to_string())?)
        .finish(&mut lf.collect().map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    
    Ok(output_path)
}

#[command]
pub async fn csv_to_parquet(input_path: String, output_path: String) -> Result<String, String> {
    let lf = LazyCsvReader::new(&input_path)
        .has_header(true)
        .finish()
        .map_err(|e| e.to_string())?;
    
    ParquetWriter::new(std::fs::File::create(&output_path).map_err(|e| e.to_string())?)
        .finish(&mut lf.collect().map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    
    Ok(output_path)
}

#[command]
pub async fn merge_csvs_to_parquet(
    input_paths: Vec<String>,
    output_path: String,
    has_header: bool,
) -> Result<MergeResult, String> {
    let frames: Result<Vec<LazyFrame>, _> = input_paths
        .iter()
        .map(|p| {
            LazyCsvReader::new(p)
                .has_header(has_header)
                .finish()
        })
        .collect();
    
    let merged = concat(frames.map_err(|e| e.to_string())?, UnionArgs::default())
        .map_err(|e| e.to_string())?;
    
    let mut df = merged.collect().map_err(|e| e.to_string())?;
    
    ParquetWriter::new(std::fs::File::create(&output_path).map_err(|e| e.to_string())?)
        .finish(&mut df)
        .map_err(|e| e.to_string())?;
    
    Ok(MergeResult { 
        row_count: df.height(), 
        output_path 
    })
}
```

```typescript
// src/lib/tauri.ts — typed frontend wrappers
import { invoke } from '@tauri-apps/api/core'

export const parquetInspect = (filePath: string) =>
  invoke<ParquetMeta>('inspect_parquet', { file_path: filePath })

export const parquetToCsv = (inputPath: string, outputPath: string) =>
  invoke<string>('parquet_to_csv', { input_path: inputPath, output_path: outputPath })

export const csvToParquet = (inputPath: string, outputPath: string) =>
  invoke<string>('csv_to_parquet', { input_path: inputPath, output_path: outputPath })

export const mergeCsvsToParquet = (inputPaths: string[], outputPath: string, hasHeader: boolean) =>
  invoke<MergeResult>('merge_csvs_to_parquet', { input_paths: inputPaths, output_path: outputPath, has_header: hasHeader })
```

---

## 4. Complete Tool Inventory (53 tools)

### 4.1 Format & Validate (11 tools) — all JS

| # | Tool | Input | Output | Library |
|---|---|---|---|---|
| 1 | **SQL Formatter** | Raw SQL | Formatted SQL | `sql-formatter` |
| 2 | **JSON Format/Validate** | Raw JSON | Pretty JSON + errors | native |
| 3 | **YAML Format/Validate** | Raw YAML | Pretty YAML + errors | `js-yaml` |
| 4 | **TOML Format/Validate** | Raw TOML | Pretty TOML | `@iarna/toml` |
| 5 | **XML Format/Validate** | Raw XML | Pretty XML | `fast-xml-parser` |
| 6 | **Avro Schema Validator** | JSON Avro schema | Valid/Invalid + fields | `apache-avro` (Rust) |
| 7 | **JSON Schema Validator** | Schema + data | Valid/Invalid + error paths | `ajv` |
| 8 | **Protobuf Linter** | `.proto` text | Syntax issues | `protobufjs` |
| 9 | **dbt YAML Validator** | `schema.yml` | Model/column tree, test errors | custom + `js-yaml` |
| 10 | **CSV Linter** | CSV text | Row/col count, type inference, issues | `papaparse` |
| 11 | **Markdown Table Formatter** | Markdown table | Aligned table | custom |

### 4.2 Converters (16 tools) — mix of JS and Rust

| # | Tool | Powered By | Notes |
|---|---|---|---|
| 12 | **JSON ↔ CSV** | JS (papaparse) | Flatten nested JSON, configurable |
| 13 | **JSON ↔ YAML** | JS (js-yaml) | Bidirectional |
| 14 | **JSON ↔ TOML** | JS | Bidirectional |
| 15 | **CSV ↔ TSV** | JS | Delimiter swap |
| 16 | **JSON → SQL INSERT** | JS | Choose dialect, table name |
| 17 | **JSON → CREATE TABLE** | JS (node-sql-parser) | Postgres, BigQuery, Snowflake, Redshift, Athena |
| 18 | **CSV → SQL INSERT** | JS | Parses CSV, generates INSERTs |
| 19 | **CSV → CREATE TABLE** | JS | Type inference, audit columns option |
| 20 | **Avro Schema → JSON Schema** | Rust (apache-avro) | |
| 21 | **JSON Schema → Avro Schema** | Rust (apache-avro) | |
| 22 | **Unix Timestamp Converter** | JS (date-fns-tz) | Seconds / ms / µs |
| 23 | **ISO 8601 / Timezone Converter** | JS (date-fns-tz) | All major timezones |
| 24 | **Number Base Converter** | JS | Dec ↔ Hex ↔ Binary ↔ Octal |
| **25** | **CSV → Parquet** ⭐ | **Rust (Polars)** | File drop, streaming, multi-GB safe |
| **26** | **Parquet → CSV** ⭐ | **Rust (Polars)** | File drop, streaming, select columns |
| **27** | **Merge CSVs → Parquet** ⭐ | **Rust (Polars)** | Multi-file drop, schema union/strict modes |

### 4.3 Inspectors & Debuggers (12 tools)

| # | Tool | Powered By | Notes |
|---|---|---|---|
| 28 | **Cron Expression Parser** | JS (cronstrue) | Unix, Quartz, EventBridge, Airflow, next 10 runs |
| 29 | **Regex Tester** | JS (native) | Matches highlighted, groups labeled, replace mode |
| 30 | **JWT Debugger** | JS (jose) | Header, payload, expiry, algorithm |
| 31 | **Connection String Parser** | JS (custom) | Postgres, MySQL, Snowflake, Redshift, BigQuery, Mongo, Kafka, Redis |
| 32 | **Parquet Inspector** | **Rust (Polars)** | Schema, row count, row groups, compression, preview 50 rows |
| 33 | **Avro File Inspector** | **Rust (apache-avro)** | Schema, record count, first N records |
| 34 | **JSONL Inspector** | JS | Count, validate, preview each record |
| 35 | **Text Diff Checker** | JS (diff) | Side-by-side or inline, great for schema diffs |
| 36 | **Data Type Inspector** | JS (custom) | Detect UUID, timestamp, Base64, JSON, IP, hex, etc. |
| 37 | **SQL Query Explainer** | JS (node-sql-parser) | Tables, columns, JOINs, CTEs, subqueries — AST-based, no LLM |
| 38 | **HTTP Status Inspector** | JS | Code → meaning + pipeline context |
| 39 | **IP Address Inspector** | JS | IPv4/IPv6, class, CIDR breakdown |

### 4.4 Generators (9 tools)

| # | Tool | Notes |
|---|---|---|
| 40 | **UUID Generator** | v1, v4, v7. Bulk. Decode v1/v7 to timestamp |
| 41 | **ULID Generator** | Bulk generation, decode to timestamp |
| 42 | **Snowflake ID Generator/Inspector** | Generate or decode (timestamp, datacenter, sequence) |
| 43 | **Test Data Generator** | Visual schema builder → JSON or CSV. Powered by @faker-js/faker |
| 44 | **Mock SQL Data** | Paste CREATE TABLE → N rows of INSERT statements |
| 45 | **Hash Generator** | **Rust**: MD5, SHA256, SHA512, xxHash, MurmurHash3. Handles large inputs fast |
| 46 | **Random String Generator** | Configurable charset, length, count |
| 47 | **Sequence Generator** | Start/step/end → comma list, array, one-per-line |
| 48 | **Dummy Column Name Generator** | Theme-based (e-commerce, finance, users) |

### 4.5 Encoders & Decoders (5 tools)

| # | Tool | Notes |
|---|---|---|
| 49 | **Base64 Encode/Decode** | Text + binary-safe file mode |
| 50 | **URL Encode/Decode** | Full URL or component mode |
| 51 | **HTML Entity Encode/Decode** | For scraping/ETL pipelines |
| 52 | **Hex ↔ String** | Common in Hive/Spark debugging |
| 53 | **Gzip Compress/Decompress** | **Rust (flate2)**: handles large CloudWatch log blobs |

---

## 5. Three New Tools — Detailed Specification

### 5.1 CSV → Parquet

**UI:**
```
  Drop CSV file(s) here, or click to browse
  ┌──────────────────────────────────────────┐
  │  📄 sales_2024.csv        (14.2 MB)  [✕] │
  └──────────────────────────────────────────┘

  Options:
  Has header row:        [✓]
  Compression:           [Snappy ▼]  (Snappy / Gzip / Zstd / None)
  Output location:       [Same folder as input ▼]

  [Preview Schema]   [Convert to Parquet]

  ─── Result ─────────────────────────────────
  ✅ sales_2024.parquet created
     Rows: 2,841,022  |  Columns: 18  |  Size: 3.1 MB (78% smaller)
  [Show in Finder]  [Inspect Parquet]
```

**Rust logic:** `LazyCsvReader::new(path).has_header(true).finish()` → `ParquetWriter`. Compression choice mapped to `ParquetCompression::Snappy` etc. For multi-GB files, Polars streams in chunks — UI shows a progress bar via Tauri events (`emit` from Rust, `listen` in React).

---

### 5.2 Parquet → CSV

**UI:**
```
  Drop Parquet file here
  ┌──────────────────────────────────────────┐
  │  📦 events_2024.parquet   (890 MB)   [✕] │
  └──────────────────────────────────────────┘

  Schema preview:
  ┌──────────────┬──────────────┬──────────┐
  │ Column       │ Type         │ Include  │
  ├──────────────┼──────────────┼──────────┤
  │ event_id     │ Utf8         │  [✓]     │
  │ user_id      │ Int64        │  [✓]     │
  │ event_ts     │ Timestamp    │  [✓]     │
  │ properties   │ Utf8 (JSON)  │  [✓]     │
  └──────────────┴──────────────┴──────────┘

  Row limit:   [All rows ▼]    Delimiter: [Comma ▼]

  [Convert to CSV]
```

**Extra:** Column selection is sent to Rust as a `select_columns: Vec<String>` param. Polars handles projection pushdown — only selected columns are read from Parquet, making it very fast even for wide files.

---

### 5.3 Merge CSVs → Parquet

**This is the "killer feature" for data engineers dealing with date-partitioned CSV exports.**

**UI:**
```
  Merge multiple CSV files into a single Parquet file

  Drop CSV files here (order matters for row sequence)
  ┌──────────────────────────────────────────────┐
  │  1. 📄 events_2024_01.csv    (234 MB)   [✕]  │
  │  2. 📄 events_2024_02.csv    (198 MB)   [✕]  │
  │  3. 📄 events_2024_03.csv    (241 MB)   [✕]  │
  │  [+ Add more files]                          │
  └──────────────────────────────────────────────┘

  Schema strategy:
    ○ Strict  — all files must have identical columns (fails fast if not)
    ● Permissive — union all columns, fill missing with null

  Options:
  Has header row:    [✓]
  Compression:       [Zstd ▼]
  Output filename:   [events_2024_merged.parquet    ]

  [Validate Schemas First]   [Merge to Parquet]

  ─── Progress ───────────────────────────────────
  ████████████████░░░░  3/4 files  |  673 MB read
  
  ─── Result ────────────────────────────────────
  ✅ events_2024_merged.parquet
     Total rows: 8,291,044  |  Size: 187 MB
  [Show in Finder]  [Inspect Parquet]
```

**Schema validation (pre-merge):** Rust reads only the schema from each file (no data read) and returns a diff table showing column mismatches. Engineer can decide strict vs permissive before committing to the full merge.

**Rust progress events:**
```rust
// Emit progress from Rust to React
app_handle.emit("merge_progress", ProgressPayload {
    files_done: i,
    files_total: input_paths.len(),
    bytes_read: bytes,
}).ok();
```

```typescript
// React listens
await listen<ProgressPayload>('merge_progress', (event) => {
  setProgress(event.payload)
})
```

---

## 6. Key Tool Specifications (carried forward + updated)

### 6.1 SQL Formatter
- CodeMirror editor with SQL syntax highlighting
- Live formatting (debounced 300ms)
- Dialect: `Standard | PostgreSQL | MySQL | BigQuery | Snowflake | Redshift | Spark SQL | T-SQL | DuckDB`
- Keyword case: UPPERCASE / lowercase / Preserve
- Indent: 2 spaces / 4 spaces / tab
- Option: "dbt mode" — wraps table refs in `{{ ref('...') }}`
- Option: "Add semicolon" toggle

### 6.2 Cron Expression Parser
- Input: 5-field, 6-field, or named (`@daily`, `@hourly`)
- Output: plain English description + next 10 runs (local TZ and UTC)
- Visual grid: 24-hour × 7-day heatmap showing when job fires
- Supports: Unix, Quartz, AWS EventBridge, dbt Cloud, Airflow

### 6.3 Connection String Parser
- Recognized dialects: PostgreSQL, MySQL, Redshift, Snowflake, BigQuery DSN, MongoDB, Kafka bootstrap, Redis, ClickHouse, Databricks JDBC
- Output table: host / port / database / user / password (masked) / SSL / extras
- Reveal/hide password toggle
- "Rebuild URL" — edit fields, reconstruct connection string
- Warnings: password in URL (security note), no SSL on non-loopback host

### 6.4 JSON → CREATE TABLE DDL
- Paste JSON object or array → infer schema
- Type inference: ISO dates → DATE/TIMESTAMP, UUIDs → UUID/STRING, long ints → BIGINT, nested objects → JSONB/JSON/RECORD, arrays → ARRAY type
- Dialect output: PostgreSQL, BigQuery, Snowflake, Redshift, Athena, MySQL
- Options: "Add audit columns" (created_at, updated_at, _loaded_at), "NOT NULL on inferred required fields"

### 6.5 Parquet Inspector
- File drop zone
- Calls Rust `inspect_parquet` command
- Displays: schema table (name / type / nullable), row count, row group count, compression codec, writer metadata
- Preview: first 50 rows in a scrollable table with fixed column headers
- Column stats: min/max/null count read from Parquet metadata (no full scan)
- One-click: "Convert to CSV", "Open in Merge tool" buttons

---

## 7. Smart Clipboard Detection

On app open or menu-bar click, check clipboard content:

```typescript
// src/lib/clipboard.ts
const RULES: Array<{ test: (s: string) => boolean; tool: string; label: string }> = [
  { test: s => /^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|WITH)\s/i.test(s), tool: 'sql-formatter', label: 'SQL query' },
  { test: s => { try { JSON.parse(s); return true } catch { return false } }, tool: 'json-formatter', label: 'JSON' },
  { test: s => s.startsWith('eyJ'), tool: 'jwt-debugger', label: 'JWT token' },
  { test: s => /^[A-Za-z0-9+/]{20,}={0,2}$/.test(s.trim()), tool: 'base64', label: 'Base64 string' },
  { test: s => /^\d{10}$|^\d{13}$|^\d{16}$/.test(s.trim()), tool: 'timestamp', label: 'Unix timestamp' },
  { test: s => /postgres:\/\/|mysql:\/\/|snowflake:\/\/|bigquery:\/\/|redshift:\/\//.test(s), tool: 'connection-string-parser', label: 'Connection string' },
  { test: s => /^(\*|[\d\-\/,]+)\s+(\*|[\d\-\/,]+)\s+(\*|[\d\-\/,]+)/.test(s.trim()), tool: 'cron-parser', label: 'Cron expression' },
  { test: s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/.test(s.trim()), tool: 'uuid-generator', label: 'UUID' },
  { test: s => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s.trim()), tool: 'timestamp', label: 'ISO 8601 timestamp' },
]
```

Display a dismissible banner at the top of the window:
```
⚡ Detected SQL query in clipboard → [Open in SQL Formatter]  [Dismiss]
```

---

## 8. Editions (Demo / Pro), Watermark & License Nudge

> **Full specification:** see `demo_pro_plan.md` for the complete Demo/Pro business + technical plan, including milestones and exit criteria. This section is the summary that lives inside the master plan.

### Editions: Demo & Pro

DataEngUtils ships as **one app binary with two runtime modes**, not two separately-built apps:

- **Demo mode** — the default state when there is **no active valid license**. A curated subset of ~10 tools is fully usable; the rest are **locked**.
- **Pro mode** — unlocked when a **valid license** is active. **All** tools are usable.

Activation flips Demo → Pro instantly at runtime. There is no separate download. (Rationale: the licensing/activation system already toggles state at runtime, so a buyer should never re-install; one codebase, one notarized DMG, one update channel.)

Any non-valid state — missing, invalid, expired, revoked, or tampered license — is treated as **Demo**.

### Tool Tiers (single source of truth)

Each tool carries a `tier: "free" | "pro"`. This is the one place that decides locking.

**Free in Demo (10):**

| Tool | Category |
|---|---|
| SQL Formatter | format |
| JSON Format / Validate | format |
| YAML ↔ JSON | convert |
| Unix Timestamp / Timezone | convert |
| Cron Expression Parser | inspect |
| JWT Debugger | inspect |
| Regex Tester | inspect |
| Base64 Encode / Decode | encode |
| URL Encode / Decode | encode |
| **Parquet Inspector** (the only free Parquet tool) | inspect |

**Locked in Demo (Pro-only):**

| Tool | Category |
|---|---|
| JSON → CREATE TABLE | convert |
| JSON → SQL INSERT | convert |
| Connection String Parser | inspect |
| UUID Generator | generate |
| Text Diff Checker | inspect |
| JSONL Inspector | inspect |
| Avro File Inspector | inspect |
| CSV → Parquet | convert |
| Parquet → CSV | convert |
| Merge CSVs → Parquet | convert |

Note: the **Parquet conversion** tools (CSV→Parquet, Parquet→CSV, Merge CSVs→Parquet) are Pro-only; only the **Parquet Inspector / viewer** is free in Demo.

### Locked Tool Behavior (Demo)

When an unlicensed user selects a locked tool:

1. The tool **window still opens** (chrome, options, and layout render normally).
2. A **sidebar lock icon** (🔒) appears next to every locked tool while in Demo. Locks disappear entirely in Pro.
3. A **license prompt** (the same modal described below) appears immediately.
4. If the user **closes** the prompt, the prompt dismisses **but the tool stays non-functional**.
5. The moment the user tries to **type in the input box**, **paste**, or **drop/upload a file**, the prompt **re-appears** and the input is rejected — so a locked tool can never actually be used in Demo.

Effectively: locked tools are previewable but unusable until a license is activated. Free tools behave exactly as today.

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
2. **Locked-tool gate** — when a locked tool is opened or the user attempts input on it (see "Locked Tool Behavior" above).

If the user has activated a valid license, the modal must never appear.

The modal should feel like a native macOS app dialog: centered rounded card, dimmed backdrop, compact native buttons, short copy, and no marketing clutter.

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│   You are using the demo version of DataEngUtils.            │
│                                                              │
│   Please consider buying a license to unlock all features.   │
│                                                              │
│   30-day money back guarantee. No question asked.            │
│                                                              │
│   [Manage License]  [Restore Purchase]  [Buy License ↗]      │
│                                                              │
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
- "Restore Purchase" → opens the restore/manage-license flow once the payment provider supports it. Until M9, it can open the pricing/license page.
- "Buy License" → opens `https://dataengutils.com/pricing` in default browser.
- "Close" → dismisses the current modal only. It does **not** permanently disable future nudges.

### License Activation (in-app)

```
Settings → License
  ┌──────────────────────────────────────────┐
  │  License Key: [____________________]     │
  │                          [Activate]      │
  │                                          │
  │  Or: [Purchase a License →]              │
  └──────────────────────────────────────────┘
```

License key format: signed JWT `{ email, type: "personal"|"team", issued_at, machine_ids: [] }`.
Verification: offline (verify HMAC signature with embedded public key). One weekly ping to `/api/license/verify` to catch revoked keys.

---

## 9. Tauri 2 Configuration

### `tauri.conf.json` (key sections)

```json
{
  "productName": "DataEngUtils",
  "version": "1.0.0",
  "identifier": "com.dataengutils.app",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:5173",
    "beforeDevCommand": "npm run dev",
    "beforeBuildCommand": "npm run build"
  },
  "app": {
    "windows": [{
      "title": "DataEngUtils",
      "width": 1100,
      "height": 700,
      "minWidth": 800,
      "minHeight": 500,
      "decorations": true,
      "hiddenTitle": true,
      "titleBarStyle": "Overlay"
    }],
    "trayIcon": {
      "iconPath": "icons/tray.png",
      "iconAsTemplate": true,
      "menuOnLeftClick": false,
      "tooltip": "DataEngUtils"
    }
  },
  "bundle": {
    "active": true,
    "targets": ["dmg", "app"],
    "icon": ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"],
    "macOS": {
      "frameworks": [],
      "minimumSystemVersion": "12.0",
      "signingIdentity": "Developer ID Application: Your Name (TEAMID)",
      "hardened_runtime": true,
      "entitlements": "entitlements.plist",
      "notarization": true
    }
  },
  "plugins": {
    "updater": {
      "pubkey": "YOUR_UPDATER_PUBLIC_KEY",
      "endpoints": ["https://releases.dataengutils.com/update/{{target}}/{{arch}}/{{current_version}}"]
    }
  }
}
```

### `Cargo.toml` (key dependencies)

```toml
[dependencies]
tauri = { version = "2", features = ["tray-icon", "image-png"] }
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
tauri-plugin-shell = "2"
tauri-plugin-updater = "2"
tauri-plugin-store = "2"          # persistent settings/license storage
tauri-plugin-global-shortcut = "2"  # ⌘⇧D global shortcut

serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }

# Data tools
polars = { version = "0.39", features = ["lazy", "parquet", "csv", "ipc", "dtype-datetime", "dtype-date", "streaming"] }
apache-avro = "0.16"
flate2 = "1.0"
sha2 = "0.10"
md5 = "0.7"
xxhash-rust = { version = "0.8", features = ["xxh3"] }
```

---

## 10. macOS App Distribution (Tauri)

### Step-by-step: Code Signing & Notarization

```bash
# 1. Prerequisites
# - Apple Developer Program membership ($99/yr)
# - Xcode Command Line Tools installed

# 2. Create certificate (in Xcode → Settings → Accounts → Manage Certificates)
# Type: "Developer ID Application"
# This allows distribution outside the Mac App Store

# 3. Export certificate to CI
# Keychain Access → export as .p12 → base64 encode for GitHub Secrets

# 4. Set environment variables (local dev or CI secrets)
export APPLE_CERTIFICATE="base64-encoded-.p12"
export APPLE_CERTIFICATE_PASSWORD="your-p12-password"
export APPLE_SIGNING_IDENTITY="Developer ID Application: Your Name (TEAMID)"
export APPLE_ID="your@email.com"
export APPLE_PASSWORD="xxxx-xxxx-xxxx-xxxx"  # App-specific password from appleid.apple.com
export APPLE_TEAM_ID="YOURTEAMID"

# 5. Build and sign in one command
npm run tauri build
# tauri-bundler automatically:
# - Compiles Rust in release mode
# - Bundles React frontend
# - Creates .app and .dmg
# - Signs with your Developer ID certificate
# - Submits to Apple for notarization via notarytool
# - Staples the notarization ticket to the DMG

# 6. Verify notarization
spctl --assess --type exec --verbose "DataEngUtils.app"
# Should output: "accepted" with source "Notarized Developer ID"
```

### GitHub Actions CI/CD

```yaml
# .github/workflows/release.yml
name: Release
on:
  push:
    tags: ['v*']

jobs:
  build-macos:
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - uses: dtolnay/rust-toolchain@stable
      - name: Install dependencies
        run: npm ci
      - name: Build and sign
        env:
          APPLE_CERTIFICATE: ${{ secrets.APPLE_CERTIFICATE }}
          APPLE_CERTIFICATE_PASSWORD: ${{ secrets.APPLE_CERTIFICATE_PASSWORD }}
          APPLE_SIGNING_IDENTITY: ${{ secrets.APPLE_SIGNING_IDENTITY }}
          APPLE_ID: ${{ secrets.APPLE_ID }}
          APPLE_PASSWORD: ${{ secrets.APPLE_PASSWORD }}
          APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
          TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
          TAURI_SIGNING_PRIVATE_KEY_PASSWORD: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}
        run: npm run tauri build
      - name: Upload to GitHub Releases
        uses: softprops/action-gh-release@v2
        with:
          files: |
            src-tauri/target/release/bundle/dmg/*.dmg
            src-tauri/target/release/bundle/macos/*.app.tar.gz
            src-tauri/target/release/bundle/macos/*.app.tar.gz.sig
```

### Homebrew Cask

```ruby
# homebrew-cask PR (after v1.0 release):
cask "dataengutils" do
  version "1.0.0"
  sha256 "paste-sha256-of-dmg-here"
  url "https://github.com/yourname/dataengutils/releases/download/v#{version}/DataEngUtils_#{version}_universal.dmg"
  name "DataEngUtils"
  desc "All-in-one toolbox for data engineers"
  homepage "https://dataengutils.com"
  app "DataEngUtils.app"
  zap trash: [
    "~/Library/Application Support/com.dataengutils.app",
    "~/Library/Preferences/com.dataengutils.app.plist",
    "~/Library/Saved Application State/com.dataengutils.app.savedState",
  ]
end
```

Install command for users: `brew install --cask dataengutils`

### Universal Binary (Intel + Apple Silicon)

```bash
# Build for both architectures in one DMG
rustup target add x86_64-apple-darwin aarch64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
# Output: DataEngUtils_1.0.0_universal.dmg (~15MB)
```

### Auto-Update Flow (Tauri Updater Plugin)

```rust
// src-tauri/src/main.rs
use tauri_plugin_updater::UpdaterExt;

tauri::Builder::default()
    .plugin(tauri_plugin_updater::Builder::new().build())
    .setup(|app| {
        let handle = app.handle().clone();
        tauri::async_runtime::spawn(async move {
            if let Ok(Some(update)) = handle.updater().check().await {
                // Silently download, notify user when ready
                handle.emit("update-available", &update.version).ok();
            }
        });
        Ok(())
    })
```

React listens for `update-available` event and shows a subtle banner: "DataEngUtils 1.1.0 is ready — restart to update."

---

## 11. Website (Next.js)

### Page Structure

```
/                    → Landing page
/demo                → In-browser tool demos (JS-only tools work here)
/pricing             → Pricing + buy
/changelog           → MDX release notes
/docs                → Documentation
/faqs                → FAQ accordion
/tools               → All 53 tools listed (SEO)
/tools/[slug]        → Per-tool page with free in-browser version + download CTA
```

### SEO Target Keywords (per-tool pages)
- "sql formatter mac app offline"
- "cron expression parser tool"
- "parquet to csv converter mac"
- "csv to parquet converter free"
- "merge csv files into parquet"
- "parquet file inspector tool"
- "json to create table sql"
- "connection string parser postgresql"
- "jwt debugger tool mac"

Each `/tools/[slug]` page includes:
1. What this tool does (1 paragraph)
2. **Free in-browser version** (runs the JS-powered equivalent in the browser — great for traffic, converts to downloads)
3. "Download DataEngUtils for the full experience" CTA
4. FAQ section (SEO long-tail)

---

## 12. Development Phases

### Phase 0 — Foundation (Week 1)
- [ ] Tauri 2 + React + Vite + Tailwind scaffold
- [ ] Sidebar + search + tool panel shell
- [ ] CodeMirror 6 wrapper component
- [ ] SplitPane (resizable input/output)
- [ ] FileDropZone component
- [ ] License system skeleton (trial counter, watermark, nudge modal)
- [ ] Settings panel
- [ ] Light/dark theme

### Phase 1 — MVP: 15 JS tools + 3 Rust file tools (Weeks 2–6)
Ship 18 tools covering the full daily workflow:

**JS tools (1 day each):**
1. SQL Formatter
2. JSON Format/Validate
3. YAML ↔ JSON
4. JSON → CREATE TABLE DDL
5. JSON → SQL INSERT
6. Cron Expression Parser
7. Unix Timestamp + ISO 8601 Converter
8. JWT Debugger
9. Connection String Parser
10. Regex Tester
11. UUID Generator
12. Base64 Encode/Decode
13. Text Diff Checker
14. URL Encode/Decode
15. JSONL Inspector

**Rust tools (2–3 days each):**
16. CSV → Parquet
17. Parquet → CSV
18. Merge CSVs → Parquet

**End of Phase 1:** Build DMG, sign, notarize. Launch.

**Launch on:** Product Hunt (Tuesday 12:01 AM PST), Hacker News (Show HN), r/dataengineering, dbt Slack `#tools`, Data Engineering Weekly newsletter, Twitter/X.

---

### Phase 2 — Power Tools (Weeks 7–11)
19. Parquet Inspector (Rust, full)
20. Avro File Inspector (Rust)
21. Avro Schema Validator
22. Test Data Generator
23. Mock SQL Data (CREATE TABLE → INSERTs)
24. Hash Generator (Rust — MD5, SHA256, xxHash, MurmurHash)
25. Gzip Compress/Decompress (Rust)
26. CSV → CREATE TABLE DDL
27. dbt YAML Validator
28. JSON Schema Validator
29. Data Type Inspector
30. SQL Query Explainer (AST)

---

### Phase 3 — Complete Inventory + Integrations (Weeks 12–18)
31–53: Remaining tools from inventory
- Alfred workflow (`npm run workflow:alfred`)
- Raycast extension
- CLI companion: `deu <tool> [input]` (small Rust binary wrapping the same commands)
- VS Code extension: "Open in DataEngUtils"
- Windows/Linux builds (Tauri cross-compilation via GitHub Actions matrix)

---

## 13. Cargo.toml Full Dependencies

```toml
[package]
name = "dataengutils"
version = "1.0.0"
edition = "2021"

[lib]
name = "dataengutils_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = ["tray-icon", "image-png"] }
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
tauri-plugin-shell = "2"
tauri-plugin-updater = "2"
tauri-plugin-store = "2"
tauri-plugin-global-shortcut = "2"
tauri-plugin-clipboard-manager = "2"

serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }
anyhow = "1"

# Data processing — the core of all file tools
polars = { 
  version = "0.39", 
  features = [
    "lazy",
    "parquet",      # Parquet read/write
    "csv",          # CSV read/write  
    "ipc",          # Arrow IPC (for future Delta support)
    "dtype-datetime",
    "dtype-date",
    "streaming",    # Memory-efficient for large files
    "describe",     # Column stats
  ]
}

# Avro support
apache-avro = "0.16"

# Compression
flate2 = "1.0"
zstd = "0.13"

# Hashing
sha2 = "0.10"
sha1 = "0.10"
md5 = "0.7"
xxhash-rust = { version = "0.8", features = ["xxh3", "xxh32", "xxh64"] }
murmur3 = "0.5"

# Utilities
uuid = { version = "1", features = ["v4", "v7"] }
chrono = { version = "0.4", features = ["serde"] }
```

---

## 14. Frontend Package.json

```json
{
  "dependencies": {
    "@tauri-apps/api": "^2.0.0",
    "@tauri-apps/plugin-dialog": "^2.0.0",
    "@tauri-apps/plugin-fs": "^2.0.0",
    "@tauri-apps/plugin-shell": "^2.0.0",
    "@tauri-apps/plugin-updater": "^2.0.0",
    "@tauri-apps/plugin-store": "^2.0.0",
    "@tauri-apps/plugin-global-shortcut": "^2.0.0",
    "@tauri-apps/plugin-clipboard-manager": "^2.0.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "sql-formatter": "^14.0.0",
    "js-yaml": "^4.1.0",
    "@iarna/toml": "^3.0.0",
    "fast-xml-parser": "^4.3.0",
    "papaparse": "^5.4.0",
    "ajv": "^8.12.0",
    "avsc": "^5.7.0",
    "protobufjs": "^7.2.0",
    "node-sql-parser": "^4.11.0",
    "cronstrue": "^2.40.0",
    "cron-parser": "^4.9.0",
    "date-fns": "^3.0.0",
    "date-fns-tz": "^2.0.0",
    "uuid": "^9.0.0",
    "ulid": "^2.3.0",
    "jose": "^5.2.0",
    "diff": "^5.1.0",
    "he": "^1.2.0",
    "codemirror": "^6.0.0",
    "@codemirror/lang-sql": "^6.6.0",
    "@codemirror/lang-json": "^6.0.0",
    "@codemirror/lang-yaml": "^6.1.0",
    "@codemirror/theme-one-dark": "^6.1.0",
    "@faker-js/faker": "^8.4.0",
    "tailwindcss": "^4.0.0"
  },
  "devDependencies": {
    "@tauri-apps/cli": "^2.0.0",
    "vite": "^5.0.0",
    "@vitejs/plugin-react": "^4.0.0",
    "typescript": "^5.4.0"
  }
}
```

---

## 15. Pre-Launch Checklist

- [ ] Apple Developer Program enrolled ($99/yr)
- [ ] GitHub repo created (private until launch)
- [ ] `dataengutils.com` domain registered
- [ ] Paddle account created + test product configured
- [ ] Plausible Analytics set up on website
- [ ] Homebrew tap repo (`homebrew-dataengutils`) created
- [ ] Twitter/X handle `@dataengutils` secured
- [ ] Product Hunt page drafted (do not publish until launch day)
- [ ] Tauri updater key pair generated (`tauri signer generate`)
- [ ] Code signing certificate created in Xcode
- [ ] All GitHub Secrets set (Apple certs, Tauri signing key)
- [ ] Test DMG installs cleanly on a fresh Mac
- [ ] Gatekeeper accepts the signed + notarized DMG
- [ ] License activation tested end-to-end
- [ ] Nudge modal tested at copy #50

---

## 16. Estimated Effort (solo engineer, Rust experience: intermediate)

| Phase | Duration | Deliverable |
|---|---|---|
| Phase 0: Foundation | 1 week | Tauri shell, sidebar, CodeMirror, license system |
| Phase 1: 18 MVP tools | 4 weeks | v1.0 — launchable |
| Website + Paddle integration | 1 week | dataengutils.com live |
| Phase 2: 12 power tools | 4 weeks | v1.1 |
| Polish + Homebrew + auto-update | 1 week | v1.2 — production |
| Phase 3: remaining tools + integrations | 4–5 weeks | v2.0 |
| **Total to v1.0 launch** | **~6 weeks** | |

**If you have zero Rust experience:** add 1–2 weeks for the Polars/Tauri command learning curve. The Rust side of this app is well-scoped — you're calling Polars APIs, not writing algorithms. The [Tauri docs](https://tauri.app/develop/calling-rust/) and [Polars user guide](https://docs.pola.rs) are both excellent.

---

## 17. Success Metrics (first 90 days)

- 500 downloads in launch week
- 50 paying customers by day 30 (breakeven at ~115 sales: $29 × 115 = $3,335/yr costs)
- 4.5+ star rating
- The CSV→Parquet / Merge tools go viral in r/dataengineering

---

_Build Phase 1 first. Ship it. Post on r/dataengineering with a demo GIF of the CSV→Parquet merge tool — that one will resonate immediately. Your first users will tell you what matters most. Listen to them._