# DataEngUtils WASM engine

Client-side Parquet/Avro engine for the browser app. Pure Rust (arrow-rs) compiled
to `wasm32-unknown-unknown`; it replaces the previous Polars-based desktop backend
so reading and writing files happens entirely in the user's browser.

## Host contract

| Item | Value |
|---|---|
| Rust target | `wasm32-unknown-unknown` |
| Host | Browser module Web Worker (Chrome ≥ 137 / Firefox ≥ 129) |
| Artifact | Core module via `wasm-pack --target web` |
| Allowed imports | wasm-bindgen glue only (`__wbg_*` / `__wbindgen_*`) |
| JS output mode | `--target web` (bundler-free ESM + async initializer) |
| Engine baseline | WebAssembly 2.0 (`wasm-tools validate --features=wasm2`) |
| Threads / clock / filesystem | none (`std::time` and `std::fs` are unused) |

### Measured artifact (release)

| Metric | Value |
|---|---|
| Raw `.wasm` | 8.4 MiB (8,800 kB) |
| **gzipped** | **2.36 MiB** (budget ≤ 4 MB) |

The budget was raised from 3 MB to 4 MB when the query/analytics family (Phase 1
onward) added `arrow-ord` / `arrow-arith`; the wasm is loaded lazily and precached
by the PWA, so +1 MB is an acceptable ceiling.

`wasm-tools print pkg/*.wasm | grep '(import '` lists 20 imports, all from the
generated wasm-bindgen glue module — no `env`, no WASI.

## Layout

- `src/types.rs` — serde structs mirroring the previous JSON contract, plus a
  typed `EngineError { code, message }`.
- `src/format.rs` — arrow → Polars-style dtype labels, cell formatting, parquet
  statistics formatting, compression labels.
- `src/csv.rs` — delimiter detection/resolution, preamble skipping, schema
  inference (arrow-csv).
- `src/parquet.rs` — inspect, schema, `parquet_to_csv`, `csv_to_parquet`.
- `src/avro.rs` — Avro container inspection.
- `src/merge.rs` — merge schema validation and strict/permissive CSV merging.
- `src/query.rs` — query IR (`Query`/`Filter`), predicate evaluation, projection,
  offset/limit, export, and statistics-based row-group pruning.
- `src/json.rs` — Parquet → JSON export (schema / schema + preview / rows) via
  `arrow-json`.
- `src/schema.rs` — Parquet schema evolution: added/removed/retyped/nullable
  columns and a backward/forward/none compatibility verdict.
- `src/profile.rs` — column profiling: null %, distinct (capped), min/max,
  mean/std, histogram, top-K; deterministic sampling via `sample_cap`.
- `src/repair.rs` — row-group-granularity salvage of a partially-corrupt Parquet
  file (skip bad groups or stop at the first error); footer must be intact.
- `src/lib.rs` — the thin `#[wasm_bindgen]` edge (`Uint8Array` in,
  `Uint8Array`/object out, `{ code, message }` errors).

Portable logic lives in the modules and is tested on the host; the edge only
converts types.

## Codecs

Read and write: Snappy, Gzip, Zstd, Brotli, LZ4, uncompressed. Snappy/Brotli/LZ4
are pure Rust; Gzip uses flate2's `rust_backend`; **Zstd uses `zstd-sys`, which
compiles C**, so a wasm-capable clang is required (see building).

## Build and test

```bash
# compile the C dependency for wasm32 (macOS: Homebrew LLVM; CI: clang)
# .cargo/config.toml points CC at Homebrew LLVM; override with
# CC_wasm32_unknown_unknown if your clang lives elsewhere.

cargo test                                   # host oracle + query tests vs e2e/fixtures
cargo clippy --all-targets -- -D warnings
wasm-pack build --release --target web       # -> pkg/
wasm-pack test --headless --chrome           # browser boundary tests
wasm-pack test --headless --firefox
wasm-tools validate --features=wasm2 pkg/*.wasm
```

From the repo root: `npm run wasm:build` and `npm run test:wasm` (vitest loads
`pkg/` with `initSync`).

### Firefox locally

wasm-pack drives geckodriver. If the system Firefox cannot be launched (common on
macOS when the app bundle is sandboxed), create an untracked `wasm/webdriver.json`
pointing at another Firefox:

```json
{ "moz:firefoxOptions": { "binary": "/path/to/firefox", "args": ["-headless"] } }
```

## Fidelity

`tests/oracle.rs` asserts the engine reproduces the exact JSON the previous
Polars backend produced for the committed fixtures in `e2e/fixtures`, including
schema, row groups, column statistics, and data previews. Newly written files
differ only in layout-independent metadata (writer identity, row-group size), so
conversion tests compare the stable subset: schema, row count, and preview.
