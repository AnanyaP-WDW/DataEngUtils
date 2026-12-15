# DataEngUtils

**Inspect, SQL-query, profile, diff schemas, convert, and repair Parquet & Avro files right in your browser — powered by Rust + Apache Arrow WebAssembly.**

DataEngUtils is an open-source, offline-first workbench of **35 client-side utilities** for data engineers, analytics engineers, ML engineers, and privacy-sensitive teams. **Everything runs locally in your browser. Zero files, queries, or schemas ever leave your device.**

[![License: AGPL-3.0 + Commercial](https://img.shields.io/badge/License-AGPL--3.0_%2B_Commercial-blue.svg)](./LICENSE)
[![Live App](https://img.shields.io/badge/App-app.dataengutils.com-0a84ff)](https://app.dataengutils.com/)
[![Sponsor](https://img.shields.io/badge/Sponsor-GitHub_Sponsors-ea4aaa?logo=githubsponsors)](https://github.com/sponsors/AnanyaP-WDW)

> **Try it now:** [https://app.dataengutils.com/](https://app.dataengutils.com/) · **Website:** [https://dataengutils.com/](https://dataengutils.com/) — no login, no server upload, works offline as a PWA.

<p align="center">
  <a href="https://app.dataengutils.com/">
    <img src="./docs/hero.gif" alt="DataEngUtils demo — 1-click Parquet Query, Data Profiler histograms, File Repair, and Row Group Pruner running 100% client-side in WebAssembly" width="100%" />
  </a>
</p>

<p align="center">
  <sub><strong>1-click Parquet Query, Data Profiler, File Repair &amp; Row Group Pruner</strong> — running locally via Rust + Apache Arrow WASM. <a href="https://www.youtube.com/watch?v=5h_0EcPC0Ss">Watch the full video walkthrough on YouTube ↗</a></sub>
</p>

---

## Why DataEngUtils?

- **100% client-side & zero upload:** Every tool runs locally in JavaScript or a **Rust → WebAssembly** engine (`arrow-rs` + `apache-avro`) inside a Web Worker.
- **Built for real data engineering workflows:** Go beyond generic text formatters — inspect Parquet row-group statistics, test predicate pushdown pruning, filter & export Parquet rows, profile distributions, diff schema evolution, salvage corrupt Parquet files, validate dbt YAML, and explain SQL ASTs.
- **Verifiably private when self-hosted:** Self-hosted builds make **zero outbound network requests** (enforced by strict CSP headers and Playwright network-guard tests).
- **Offline-first PWA:** Precaches the app and WASM engine on first load so it works on flights and in air-gapped environments.

---

## All 35 Tools

### Parquet & Avro Workbench (Rust + Apache Arrow WASM)

| Tool | What it does |
|---|---|
| **Parquet Inspector** | Inspect schema, metadata, compression, row groups, and preview rows |
| **Parquet Query** | Select columns, filter rows with predicates, preview, and export to CSV / Parquet / JSON |
| **Parquet Data Profiler** | Compute per-column nulls, distinct counts, min/max, and value distributions |
| **Parquet Schema Evolution** | Diff two Parquet schemas and check forward/backward compatibility |
| **Parquet Row Group Pruner** | Simulate predicate pushdown against row-group min/max statistics |
| **Parquet File Repair** | Inspect damaged Parquet files and salvage readable row groups |
| **CSV → Parquet** | Convert CSV to compressed Parquet (Snappy, Zstd, Gzip, LZ4, Brotli) |
| **Parquet → CSV** | Project columns, limit rows, and export Parquet to CSV |
| **Parquet → JSON** | Export Parquet rows as JSON / NDJSON for debugging & APIs |
| **Merge CSVs → Parquet** | Validate schemas across multiple CSVs and merge into one Parquet file |
| **Avro File Inspector** | Inspect Apache Avro container schemas and browse records |
| **Avro Schema Validator** | Validate Avro `.avsc` schemas and check definitions |

### SQL, Schemas & Data Generation

| Tool | What it does |
|---|---|
| **SQL Formatter** | Format queries across Postgres, BigQuery, Snowflake, Redshift, and more |
| **SQL Query Explainer** | Parse SQL AST to inspect referenced tables, CTEs, joins, and structure |
| **dbt YAML Validator** | Validate dbt model/source YAML files |
| **CSV → CREATE TABLE** | Infer column types from CSV and generate SQL DDL |
| **JSON → CREATE TABLE** | Infer relational schemas from JSON payloads |
| **JSON → SQL INSERT** | Turn JSON records into parameterized/escaped `INSERT` statements |
| **JSON Schema Validator** | Validate JSON documents against JSON Schema |
| **JSONL Inspector** | Inspect and filter newline-delimited JSON (`ndjson` / `jsonl`) |
| **Test Data Generator** | Generate realistic synthetic datasets (CSV / JSON) |
| **Mock SQL Data** | Generate `CREATE TABLE` + mock `INSERT` seed scripts |

### Everyday Developer & Pipeline Utilities

- **Format / Convert:** JSON Format & Validate, YAML ↔ JSON, Unix Timestamp / Timezone
- **Inspect:** Cron Expression Parser, JWT Debugger, Connection String Parser (Postgres, MySQL, Snowflake, Redis, Kafka), Regex Tester, Text Diff Checker, Data Type Inspector
- **Generate / Encode:** UUID Generator (v4 / v7), Hash Generator (MD5, SHA-256, SHA-512), Base64 Encode/Decode, URL Encode/Decode

---

## Self-Hosting

DataEngUtils compiles to static files (HTML, JS, CSS, and the `.wasm` binary) — there is **no backend server** and **no database**. Default builds inject **no analytics** and make **zero external requests**.

### Option 1: Docker Compose (1 command)

```bash
git clone https://github.com/AnanyaP-WDW/DataEngUtils.git
cd DataEngUtils
docker compose up -d
```

Open `http://localhost:8080`. The included [Dockerfile](./Dockerfile) builds the Rust WASM engine and frontend in multi-stage containers and serves the static bundle from `nginx:alpine` with a strict zero-outbound Content Security Policy (`docker/nginx.conf`).

### Option 2: Static Build (Cloudflare Pages, Netlify, GitHub Pages, S3, nginx)

```bash
npm install
npm run wasm:build
npm run build
```

Serve the generated `dist/` directory from any static web host with `application/wasm` MIME support.

---

## Development

### Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Node.js | 20+ | frontend & tests |
| Rust + `wasm32-unknown-unknown` | stable | building the WASM engine |
| `wasm-pack` | 0.15+ | compiling `wasm/` to JS/WASM |
| wasm-capable `clang` / `llvm-ar` | — | compiling `zstd-sys` C sources (see [wasm/README.md](./wasm/README.md)) |

### Quick Start

```bash
git clone https://github.com/AnanyaP-WDW/DataEngUtils.git
cd DataEngUtils
npm install
npm run wasm:build
npm run dev
```

### Useful Commands

| Command | Description |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Typecheck + production build (`dist/`) |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint on `src/` |
| `npm run typecheck` | TypeScript check |
| `npm run test` | Unit tests (Vitest) |
| `npm run wasm:build` | Compile Rust engine to `wasm/pkg` |
| `npm run test:wasm` | Vitest integration test against compiled WASM |
| `npm run test:e2e` | Playwright E2E (Chromium + Firefox); builds WASM first |
| `cd wasm && cargo test` | Rust engine unit & fixture tests |
| `cd wasm && cargo clippy --all-targets -- -D warnings` | Rust lint |

### Architecture

```text
src/              React 18 + TypeScript + Tailwind v4 frontend
  tools/<id>/     Self-contained tool modules (pure JS or WASM-backed)
  workers/        Web Worker hosting the compiled WASM module off the UI thread
  lib/engine.ts   Typed RPC client for the WASM worker
wasm/             Rust crate (arrow-rs + apache-avro) compiled to wasm32-unknown-unknown
e2e/              Playwright specs (Chromium + Firefox) & Parquet/Avro fixtures
tests-wasm/       Vitest integration tests against wasm/pkg
docker/           Zero-outbound nginx configuration for self-hosting
```

---

## Reporting Bugs & Requesting Features

Found a bug or want a new data engineering tool added? Please open an issue using one of our templates:

- **[Report a Bug](https://github.com/AnanyaP-WDW/DataEngUtils/issues/new?template=bug_report.md)** — include the affected tool, browser/OS version, and clear steps to reproduce. **Never attach real or sensitive production files**; use a small synthetic sample instead.
- **[Request a Tool or Feature](https://github.com/AnanyaP-WDW/DataEngUtils/issues/new?template=tool_request.md)** — describe the workflow, why running 100% client-side helps, and an example input/output if applicable.
- **Security Vulnerabilities:** Do **not** open a public issue. Use GitHub Private Vulnerability Reporting or see [SECURITY.md](./SECURITY.md).

---

## License & Commercial Licensing

DataEngUtils is **dual-licensed** under the **GNU Affero General Public License v3.0 (AGPL-3.0)** ([LICENSE](./LICENSE)) and a **Commercial License** ([COMMERCIAL.md](./COMMERCIAL.md)).

- **Individuals & open-source users:** Free to use and self-host under AGPL-3.0 (keeping license notices and the §13 source offer intact).
- **Companies & organizations:** Deploying on internal or external company domains without AGPL-3.0 obligations (e.g., under a "No-AGPL" policy), white-labeling/custom branding, embedding in proprietary products, or needing signed air-gapped bundles & commercial invoicing? See **[COMMERCIAL.md](./COMMERCIAL.md)**.
- **Contributors:** Submitting a pull request requires agreeing to our Contributor License Agreement — see **[CLA.md](./CLA.md)** and **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

---

## Support & Built By

Built by **Ananya Pathak** ([ananyapathak.xyz](https://ananyapathak.xyz/)) at **[TeamPocket](https://teampocket.ananyapathak.xyz/)** — an independent practical R&D lab creating privacy-first, open-source software for engineering, science, and technical teams.

Need help with DataOps/MLOps pipelines, LLM systems, or custom internal data tooling? See **[Consulting](https://ananyapathak.xyz/consulting)**.

If DataEngUtils saves you time, consider starring the repo or supporting development via [GitHub Sponsors](https://github.com/sponsors/AnanyaP-WDW).
