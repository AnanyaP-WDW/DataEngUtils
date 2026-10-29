2) Top 5 Ranked New Parquet/Big Data Tools
Ranked by pain point frequency, code complexity saved, UI naturalness, and gap in current toolset.
🥇 Rank 1: Parquet Schema Evolution / Compatibility Checker
- Problem: Data engineers routinely compare parquet schemas across pipeline versions to identify breaking changes. Currently requires manual diffing or external tools.
- UI: Two file inputs + compatibility mode selector (backward/forward/none) → diff table showing added/removed columns, type changes, and compatibility verdict.
- Rust crates: polars-parquet to read metadata from both files; comparison logic in Rust; React table for display.
- Tier: Pro (schema-analysis tool; fits the "pro" tier where other schema tools live).
🥈 Rank 2: Parquet → JSON Converter
- Problem: Need to inspect parquet structure/schema without loading into a database or writing CSV. JSON is the most portable format for debugging, documentation, or API design.
- UI: File input + output format selector (full schema / schema + 50-row preview / preview only) → JSON output in textarea + "Copy" button + "Download .json".
- Rust crates: polars read_parquet → JSON serialization; minimal Rust, mostly JS display.
- Tier: Free (inspection-adjacent; similar to the free parquet-inspector).
🥉 Rank 3: Parquet Data Profiler / Distribution Browser
- Problem: Understanding data distributions, null percentages, min/max ranges, and unique counts across row groups for data quality checks — currently done by writing scripts or using heavy BI tools.
- UI: Tabular view of row groups × columns: sparkline histograms, null % badge, min/max values, unique count. Filterable by column. Builds on the existing inspector's metadata.
- Rust crates: polars-parquet column statistics (already partially in inspector); add histogram computation; lightweight React charting or canvas.
- Tier: Pro (inspection-adjacent; professional data quality tool).
#4: Parquet File Repair / Bad-Record Escrow
- Problem: Corrupted parquet files are common in production. Engineers need to extract valid records while skipping/bailing on bad rows — no existing tool handles this.
- UI: File input + bad-record policy (skip vs stop) → output path selector → progress + count of records skipped vs total.
- Rust crates: polars-parquet with error handling; polars LazyFrame with on_error; output sink.
- Tier: Pro (file manipulation tool; similar to csv-to-parquet).
#5: Parquet Row Group Pruner / Predicate Visualizer
- Problem: Figuring out which row groups contain data matching a filter condition (e.g., "age > 30") to optimize query planning and avoid scanning irrelevant data.
- UI: Input parquet file + filter expression (simple comparison: "column > value") → table of row groups with: rows count, min/max per column, "matches filter" badge → checkboxes to select row groups to prune.
- Rust crates: polars-parquet metadata reads (already have stats); simple filter parser; React table.
- Tier: Free (inspection-adjacent; extends the free parquet-inspector concept).
3) Why These Rank This Way
Rank	Why It Ranks High
1 Schema Evolution	Daily pain for streaming pipelines; UI natural as diff table; saves significant manual coding.
2 JSON Converter	Most portable format; lowest implementation complexity; immediate utility for every parquet user.
3 Data Profiler	Distributions are the #1 thing engineers ask about after basic inspection; builds on existing inspector infra.
4 File Repair	Corrupted files happen frequently in production; unique value — no competitor in the toolset.
5 Row Group Pruner	Optimizes query planning; uses already-collected metadata; niche but high-value for analytics engineers.
4) Quick Tier Verdict
Tier
Free (currently: 18 tools)
Pro (currently: 17 tools)
This follows the existing pattern: inspection/viewer tools tend to be free; conversion/analysis tools are pro. The parquet-inspector is the sole free parquet tool, and the new free additions would extend that model.
5) Other Format Gaps Noted
- No ORC support — the codebase handles Parquet + Avro, but not Apache ORC files.
- No Delta Lake / Iceberg metadata tools — common big data table formats not represented.
- The only free parquet tool is the Inspector — all conversion/merge tools are pro-only, per the deliberate demo_pro_plan.md design.
Bottom line: If you want to add 1–2 tools now, the Schema Evolution Checker (Pro) and Parquet → JSON Converter (Free) give the highest ROI — they address the most common pain points with the least implementation complexity and fit the existing tier model cleanly.

---

# 6) Query & Analytics Parquet family — implementation spec

Everything below runs on the **existing arrow-rs WASM engine** (`wasm/`), the
Web Worker RPC (`src/workers/engine.worker.ts` + `src/lib/engine.ts`), and the
existing `FileToolZone` / `downloadBlob` plumbing. **No DuckDB / no second
runtime.** Only three crates are added: `arrow-ord` (comparisons), `arrow-arith`
(boolean + aggregates), and `arrow-json` (JSON export).

## 6.1 Tools (6 new → 35 total, 18 free / 17 pro)

| # | Tool | id | Tier | Category | Engine |
|---|---|---|---|---|---|
| 1 | Parquet Query | `parquet-query` | pro | inspect | `query` + `export_query` |
| 2 | Parquet Row Group Pruner | `parquet-row-group-pruner` | free | inspect | `prune_row_groups` |
| 3 | Parquet → JSON | `parquet-to-json` | free | convert | `parquet_to_json` |
| 4 | Parquet Schema Evolution Checker | `parquet-schema-evolution` | pro | inspect | `compare_parquet_schemas` |
| 5 | Parquet Data Profiler | `parquet-data-profiler` | pro | inspect | `profile_parquet` |
| 6 | Parquet File Repair | `parquet-file-repair` | pro | convert | `repair_parquet` |

## 6.2 Engine API (additions)

```rust
// query.rs — powers #1 and #2
struct Query { select: Vec<String>, filter: Option<Filter>, offset: Option<usize>, limit: Option<usize> }
enum Filter { And(Vec<Filter>), Or(Vec<Filter>), Not(Box<Filter>),
              Cmp { column, op: Op, value: Literal }, In { column, values: Vec<Literal> },
              IsNull { column, negated: bool } }
enum Op { Eq, Ne, Lt, Le, Gt, Ge }   enum Literal { Int, Float, Str, Bool, Null }
fn query_preview(name, bytes, &Query) -> { columns, rows(≤1000), matched_rows, returned_rows, total_rows }
fn export_query(bytes, &Query, format: csv|parquet|json) -> ConversionOutput
fn prune_row_groups(bytes, &Filter) -> PruneResult { row_groups:[{index,row_count,can_match,reason,columns}], pruned, scanned, has_statistics }

// json.rs      fn parquet_to_json(bytes, mode: schema|schema_preview|rows) -> ConversionOutput
// schema.rs    fn compare_parquet_schemas(a, b, mode: backward|forward|none) -> SchemaDiff { added, removed, retyped, nullable_changed, compatible, reasons }
// profile.rs   fn profile_parquet(bytes, sample_cap) -> Vec<ColumnProfile>  // count, null%, distinct(capped), min/max, mean/std, histogram, top_k
// repair.rs    fn repair_parquet(bytes, policy: skip|stop) -> { bytes(Option), groups_total, groups_read, groups_failed, rows_recovered, rows_lost }
```

The `Query`/`Filter` cross the boundary as a **JSON string** (parsed with
`serde_json`); everything else follows the existing `{code,message}` error +
`Uint8Array`/object result contract. Nulls never satisfy a `Cmp` (SQL
semantics); `IsNull` handles them.

## 6.3 Acceptance criteria per tool

- **Parquet Query** — select columns + filter rows + offset/limit; results table;
  export CSV / Parquet / JSON. `age > 30` on the people fixture returns ids 3,4.
  Unknown column and type-mismatch are user-facing errors.
- **Row Group Pruner** — given a predicate, marks each row group scanned vs
  pruned-by-stats; `id > 4` on `multi_row_group` prunes 2 of 3 groups. A file
  without statistics reports "unknown", never a wrong prune.
- **Parquet → JSON** — three modes (schema only / schema + 50-row preview / rows);
  copy + download `.json`.
- **Schema Evolution** — two files → added/removed/retyped/nullable-changed columns
  + a backward/forward/none verdict with reasons.
- **Data Profiler** — per column: count, null %, distinct (capped), min/max,
  mean/std (numeric), histogram (numeric/date), top-K (string). Nested columns →
  "unsupported".
- **File Repair** — read row group by row group, skip failed groups
  (`skip` continues, `stop` bails); report groups read/failed and rows
  recovered/lost; download the salvaged file.

## 6.4 Tests & fixtures

- Engine: `wasm/tests/query.rs`, `schema.rs`, `profile.rs`, `repair.rs` (host, `cargo test`) with **hand-computed** expectations from the committed fixtures.
- Boundary: `wasm/tests/web.rs` (`wasm-pack test --headless --chrome|--firefox`).
- JS integration: `tests-wasm/` (`npm run test:wasm`).
- E2E: `e2e/tools-parquet-query.spec.ts` (+ a11y, network + console guards).
- New fixtures are written by an `#[ignore]`d arrow-based generator test
  (the old Polars generator was removed with `src-tauri`): a schema-evolution
  pair, a profiler fixture, and a damaged multi-row-group file (data page bytes
  corrupted, footer intact).

## 6.5 Phases & exit criteria (agent loop)

Cross-cutting gate every phase: `npm run lint && npm run typecheck && npm run test`
and `cd wasm && cargo clippy --all-targets -- -D warnings`.

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 | This spec + tier counts | docs only; tests untouched |
| 1 | query core: IR, `query_preview`, `export_query` (csv/parquet), `prune_row_groups`; add `arrow-ord`/`arrow-arith` | `cargo test` (new `tests/query.rs`); `wasm-pack build` size recorded (budget raised to 4 MB gzip); `wasm-pack test` chrome+firefox; `npm run test:wasm` |
| 2 | `parquet_to_json` (`arrow-json`); worker ops; `engine.ts`; tools #2 Row Group Pruner + #3 Parquet → JSON | E2E new spec green (prune 2/3; JSON download); full `playwright` green |
| 3 | Parquet Query tool (filter builder + projection + limit + export) | E2E: filter/projection/limit/exports; locks when unlicensed |
| 4 | Schema Evolution Checker | engine tests on v1/v2 fixture; E2E two-file diff + verdict |
| 5 | Data Profiler | engine tests (null %, distinct, histogram); E2E renders profile |
| 6 | File Repair | engine test on damaged fixture; E2E repair + download |
| 7 | UI polish, a11y, perf | axe 0 serious on new tools; `npm run lighthouse` no regression; screenshots reviewed |

**Registration checklist** — each new tool touches six places: `src/lib/tools.ts`,
`src/lib/tool-registry.ts`, `src/lib/tools.test.ts`, `src/lib/demo-pro-qa.test.ts`,
`e2e/a11y.spec.ts`, `scripts/capture-screenshots.mjs`.

## 6.6 Ceilings & risks

- **WASM size** — budget raised to **≤ 4 MB gzip** (wasm loads lazily, precached by the PWA). Re-check every phase.
- **Data Profiler** — distinct counts capped (~100k); percentiles sampled for large inputs; bounded by the 512 MB / 1.5 GB size guard.
- **File Repair** — recovery granularity is the **row group** (arrow-rs cannot recover mid-page); a corrupt **footer** is unrecoverable in v1 (clear error, no false success).
- **No SQL** in v1 — structured filter builder only; SQL-text mode is an optional later phase (would reuse the bundled `node-sql-parser`).