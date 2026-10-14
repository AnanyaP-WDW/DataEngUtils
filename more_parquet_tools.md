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
Free (currently: 10 tools)
Pro (currently: 20 tools)
This follows the existing pattern: inspection/viewer tools tend to be free; conversion/analysis tools are pro. The parquet-inspector is the sole free parquet tool, and the new free additions would extend that model.
5) Other Format Gaps Noted
- No ORC support — the codebase handles Parquet + Avro, but not Apache ORC files.
- No Delta Lake / Iceberg metadata tools — common big data table formats not represented.
- The only free parquet tool is the Inspector — all conversion/merge tools are pro-only, per the deliberate demo_pro_plan.md design.
Bottom line: If you want to add 1–2 tools now, the Schema Evolution Checker (Pro) and Parquet → JSON Converter (Free) give the highest ROI — they address the most common pain points with the least implementation complexity and fit the existing tier model cleanly.