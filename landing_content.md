# DataEngUtils — Landing Page Content

Copy deck for the marketing site. Everything below is grounded in the shipped
app (35 tools, 18 free / 17 pro, 100% client-side). Pull from it; don't
paraphrase claims into something the product doesn't do.

---

## 1. Hero

**Headline (pick one):**
- **The data-engineering toolbox that never uploads your files.**
- **Parquet, CSV, SQL, Avro — handled locally, in your browser.**
- **35 data-engineering tools. Zero uploads. Works offline.**

**Subhead:**
> Format SQL, inspect and query Parquet, convert CSVs, profile schemas, and more
> — all running 100% in your browser. Your files never leave your device. No
> upload, no server, no account.

**Primary CTA:** `Open the app — free`
**Secondary CTA:** `See all 35 tools` · `Buy Pro`

**Trust strip (under the fold):**
`Works offline` · `No sign-up` · `Chrome & Firefox` · `Open the file, nothing is uploaded`

---

## 2. The problem

Data engineers paste production data into random websites every day — a CSV, a
Parquet file, a connection string, a JWT. Those "free online converters" **upload
your data to someone else's server**. That's a compliance incident waiting to
happen, and it's slow.

The tools that *are* safe (a local Spark job, a Polars snippet, a laptop CLI)
mean writing code for something that should be a 10-second click.

**DataEngUtils is the 10-second click that never uploads anything.**

---

## 3. USP — why DataEngUtils

1. **Truly private.** The entire app is static files. There is no backend. Files
   are read locally; nothing is sent anywhere. A strict Content-Security-Policy
   (`connect-src 'self'`) makes "no exfiltration" a property of the build, not a
   promise.
2. **Real Parquet/Avro, not a toy.** A Rust engine (Apache Arrow + Apache Avro)
   compiled to WebAssembly parses and writes production formats — inside a Web
   Worker, so the page never freezes.
3. **Works offline.** Install it as an app; after the first load it runs with no
   network at all.
4. **One toolbox, 35 tools.** SQL, JSON, YAML, Cron, JWT, connection strings,
   timestamps, hashes, UUIDs, Base64, URLs, diffs — plus a full **Parquet &
   Avro workbench**.
5. **No account, no telemetry.** Open the URL and work.
6. **Fast and honest.** No "upload → wait → download". The file stays on disk.

---

## 4. How it works (the privacy section)

> **Your file goes from your disk to your browser. That's the whole trip.**

- The app is a static site — HTML, CSS, JS, and one WebAssembly engine.
- When you drop a Parquet or Avro file, the engine reads the bytes locally in a
  Web Worker and returns the results. There is no network request.
- No analytics, no fonts, no CDN calls. The security policy only allows requests
  to the app's own origin.
- Ever. That's why it works with your Wi-Fi off.

**Supported formats:** Parquet (Snappy, Gzip, Zstd, Brotli, LZ4, uncompressed),
Avro, CSV/TSV, JSON, JSONL, YAML, SQL.
**Browsers:** Chrome 137+ and Firefox 129+ (modern WebCrypto + WebAssembly).

---

## 5. The tools (35 total — 18 free, 17 Pro)

### Free (no licence needed)

| Tool | What it does |
|---|---|
| SQL Formatter | Format/beautify SQL across 9 dialects (Postgres, BigQuery, Snowflake, …) |
| JSON Format / Validate | Pretty-print, validate, minify JSON with inline errors |
| YAML ↔ JSON | Convert either direction |
| Unix Timestamp / Timezone | Epoch ↔ ISO 8601, any timezone |
| Cron Expression Parser | Describe a schedule + the next 10 runs |
| JWT Debugger | Decode header/payload and expiry offline |
| Connection String Parser | Split Postgres/MySQL/Snowflake/Redis/Kafka URLs into fields |
| Regex Tester | Live match highlighting, groups, and replace |
| Text Diff Checker | Side-by-side / inline diffs |
| JSONL Inspector | Per-line validity + summary for NDJSON |
| Parquet Inspector | Schema, row groups, column stats, and a row preview |
| Parquet Row Group Pruner | See which row groups a filter can skip (predicate pushdown) |
| Parquet → JSON | Export schema, a preview, or all rows as JSON |
| Data Type Inspector | Detect UUID / IP / JWT / Base64 / hex, etc. |
| UUID Generator | Generate v1/v4/v7, or decode a UUID |
| Hash Generator | MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512 |
| Base64 Encode / Decode | Text and files |
| URL Encode / Decode | Component or full-URL encoding |

### Pro (one-time licence)

| Tool | What it does |
|---|---|
| **Parquet Query** | Select columns + filter rows + limit, with a results table and CSV/Parquet/JSON export |
| **Parquet Data Profiler** | Null %, distinct counts, min/max, mean/std, histograms, top values — per column |
| **Parquet Schema Evolution** | Diff two schemas: added/removed/retyped columns + backward/forward verdict |
| **Parquet File Repair** | Salvage readable row groups from a partially-corrupt Parquet file |
| **CSV → Parquet** | Convert with delimiter auto-detection, preamble skip, compression choice |
| **Parquet → CSV** | Export with column selection, row limits, delimiters |
| **Merge CSVs → Parquet** | Union or strict-merge multiple CSVs into one Parquet, with progress |
| **Avro File Inspector** | Schema, metadata, and a record preview |
| **Avro Schema Validator** | Validate an Avro schema |
| **CSV → CREATE TABLE** | Infer types and generate DDL |
| **JSON → CREATE TABLE** | Generate DDL from sample JSON |
| **JSON → SQL INSERT** | Generate INSERT statements from JSON |
| **dbt YAML Validator** | Validate dbt model/source YAML |
| **JSON Schema Validator** | Validate data against a JSON Schema |
| **SQL Query Explainer** | List tables, joins, CTEs and columns via the SQL AST |
| **Test Data Generator** | Generate mock rows (JSON or CSV) from a field spec |
| **Mock SQL Data** | Generate INSERTs from a CREATE TABLE |

---

## 6. Marquee feature — the Parquet & Avro workbench

> **Do to Parquet what you do to text.**

Most online tools stop at "upload your file". DataEngUtils gives you a full
local workbench:

- **Inspect** — schema, row groups, per-column stats (min/max/nulls), compression.
- **Query** — pick columns, filter rows, preview, then export to CSV/Parquet/JSON.
- **Profile** — null %, distinct, ranges, distributions, and top values.
- **Compare** — check schema evolution between two pipeline versions and get a
  backward/forward compatibility verdict.
- **Prune** — see which row groups a predicate can skip, using the file's own
  statistics.
- **Repair** — recover the readable row groups from a corrupt file.
- **Convert** — CSV ↔ Parquet, merge CSVs, Parquet → JSON, Avro inspection.

All of it runs on a Rust engine (Apache Arrow) compiled to WebAssembly — the same
technology behind `parquet-wasm` — with no upload.

---

## 7. Positioning

| | Sketchy online converters | Desktop dev toolkits | **DataEngUtils** |
|---|---|---|---|
| Uploads your file | **Yes** | No | **No** |
| Works offline | No | Yes | **Yes** |
| Runs in the browser | Yes | No | **Yes** |
| Parquet / Avro engine | Rarely | Sometimes | **Yes (WASM)** |
| Data-engineering focus | No | Partial | **Yes** |
| Account required | Often | No | **No** |

**vs. DevUtils:** DevUtils is a horizontal dev toolbox. DataEngUtils is vertical
— SQL-, Parquet-, Avro-, and schema-centric, built for data engineers.

---

## 8. Pricing

> **Buy once. Use forever. Works offline.**

| | Free | Pro |
|---|---|---|
| Tools | 18 | All 35 |
| Parquet/Avro workbench | Inspector + Pruner + JSON | **Full** (Query, Profiler, Evolution, Repair, Convert, Merge) |
| Price | $0 | **one-time** (Personal / Team) |
| Account | none | none — offline licence key |
| Updates | included | included |

- **Personal** — 1 seat, perpetual, offline activation.
- **Team** — 5 seats.
- **30-day money-back guarantee. No questions asked.**
- Licence keys activate **offline** (Ed25519-signed); no online check required.

---

## 9. FAQ

**Do you upload my files?**
No. The app has no backend. Files are read in your browser and never sent
anywhere. You can turn off your Wi-Fi and it still works.

**How does it read Parquet/Avro without a server?**
A Rust engine (Apache Arrow + Apache Avro) compiled to WebAssembly runs locally
in a Web Worker.

**Do I need to sign up?**
No.

**Does it work offline?**
Yes — install it as an app (PWA) and it works with no network after the first load.

**Which browsers?**
Chrome 137+ and Firefox 129+.

**Is the licence online?**
No. Paste your key once; it's verified locally and works offline.

**What if I need a refund?**
30-day money back, no questions asked.

---

## 10. SEO notes (tool landing pages)

One page per tool, each targeting its own query, all sharing the privacy angle:

- `sql formatter online`, `json formatter`, `yaml to json`, `cron expression
  parser`, `jwt decoder`, `postgres connection string parser`, `regex tester`,
  `diff checker`, `base64 decoder`, `url decoder`, `uuid generator`, `sha256
  generator`, `timestamp converter`.
- Parquet cluster: `parquet viewer online`, `inspect parquet file`, `parquet to
  csv`, `csv to parquet`, `parquet to json`, `merge csv to parquet`, `parquet
  schema diff`, `parquet data profiler`, `repair parquet file`, `parquet query`,
  `avro viewer`.
- Keyword angle: **"without uploading"** / **"offline"** / **"client-side"** —
  e.g. *"Parquet viewer online — without uploading your file."*

---

## 11. Microcopy

- **Drop zone:** `Drop Parquet or browse` / `Everything stays on your device.`
- **Home panel:** `Runs 100% in your browser. Your files never leave your device.`
- **Footer tagline:** `Local-first data tooling. No uploads, ever.`

---

## 12. One-liners (for ads / social / meta)

- The data-engineering toolbox that never uploads your files.
- Parquet in. Parquet out. Nothing uploaded.
- Stop pasting production data into random websites.
- 35 data-engineering tools that run entirely in your browser.
- Inspect, query, profile, and repair Parquet — offline.
