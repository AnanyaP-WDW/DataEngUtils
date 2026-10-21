# DataEngUtils

An all-in-one toolbox for data engineers — format SQL, inspect Parquet, convert
CSVs, debug Cron schedules, and 25 more tools. **Everything runs in your browser
(Chrome / Firefox). Files never leave your device.** With an active licence the
app sends only a SHA-256 hash of the key to `dataengutils.com`, to check for
refunds and cancellations; no files, tool inputs, or account data are sent.

Built with **React**, **TypeScript**, **Vite**, and a **Rust → WebAssembly**
engine (arrow-rs + apache-avro) for Parquet/Avro work.

## Why client-side

- No account and no file upload — the whole app is static files. The only
  network call is the hashed licence revocation check.
- The Parquet/Avro engine is compiled to WebAssembly and runs in a Web Worker.
- Works offline after the first load.

## Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Node.js | 20+ | everything |
| Rust | stable | building the WASM engine |
| a wasm-capable `clang` | — | building the engine (`zstd-sys` compiles C) |

Browser baseline: Chrome ≥ 137 or Firefox ≥ 129 (Ed25519 WebCrypto).

## Quick start

```bash
# 1. Clone
git clone <repo-url>
cd DataEngUtils

# 2. Install dependencies
npm install

# 3. Build the WASM engine (for the Parquet/Avro tools)
npm run wasm:build

# 4. Run the dev server
npm run dev
```

Open the printed localhost URL. Hot reload is enabled for frontend changes.

## Useful commands

| Command | Description |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build (`dist/`) |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint on `src/` |
| `npm run typecheck` | TypeScript check |
| `npm run test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright E2E (Chromium + Firefox); builds the engine first |
| `npm run wasm:build` | Build the Rust engine to `wasm/pkg` |
| `npm run test:wasm` | Vitest integration test against the built engine |
| `cd wasm && cargo test` | Rust engine tests |
| `cd wasm && cargo clippy --all-targets -- -D warnings` | Rust lint |

## Project layout

```
src/              React frontend (tools, components, lib, workers)
wasm/             Rust → WebAssembly engine (arrow-rs + apache-avro)
e2e/              Playwright specs + cross-engine fixtures
tests-wasm/       Vitest integration test for the compiled engine
browser_plan.md   The current plan (browser conversion, chunks 0–8)
```

## Tools

29 tools across format, convert, inspect, generate, and encode categories.
Sixteen are free; the other 13 unlock with an offline licence key. See
`demo_pro_plan.md`.

## Deployment

`npm run build` emits a static `dist/` that deploys to Cloudflare Pages.

## License

MIT — see [LICENSE](./LICENSE).

For the plan, see [browser_plan.md](./browser_plan.md).
