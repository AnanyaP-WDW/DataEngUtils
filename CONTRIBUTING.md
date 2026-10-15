# Contributing to DataEngUtils

Thanks for your interest in contributing.

## Getting started

1. Fork and clone the repository.
2. Run `npm install`.
3. Start development with `npm run dev` and open the printed localhost URL.

The app is 100% client-side. Everything — including Parquet/Avro parsing — runs
in the browser; there is no server and no data leaves the device.

### Building the WASM engine (only needed for the 5 file tools)

The Parquet/Avro tools run on a Rust engine compiled to WebAssembly. Prebuilt
output is not committed, so build it once:

```bash
npm run wasm:build
```

This needs a Rust toolchain plus a wasm-capable `clang` (the `zstd-sys`
dependency compiles C). `wasm/README.md` has the host contract, the size budget,
and the macOS `CC_wasm32_unknown_unknown` note for Homebrew LLVM.

## Before opening a PR

Ensure all checks pass locally:

```bash
npm run lint
npm run typecheck
npm run test
npm run wasm:build && npm run test:e2e   # if engine is built
cd wasm && cargo clippy --all-targets -- -D warnings
```

## Code conventions

- Match the existing file layout under `src/tools/`, `src/components/`, and
  `src/lib/`.
- Prefer pure functions in a tool's `format.ts` (or `src/lib/`) with a small
  Vitest unit test.
- The 5 file tools call the WASM engine through `src/lib/engine.ts`. Do not
  import from `wasm/pkg` directly.
- Keep everything client-side: no network calls, no server, no data exfiltration.
- Keep changes focused — one tool or one plan chunk per PR when possible.

## Workflow

Work follows the ordered chunks in [browser_plan.md](./browser_plan.md). Do not
skip ahead without meeting the exit criteria for the current chunk.

## Testing

- Unit tests: Vitest, `node` environment (`src/**/*.test.ts`).
- E2E: Playwright against the production build, Chromium + Firefox
  (`e2e/*.spec.ts`). A network guard fails any test that makes an off-origin
  request.
- Engine: `cd wasm && cargo test` (host oracle vs `e2e/fixtures`), plus
  `npm run test:wasm` and `wasm-pack test`.

## Deployment

The static `dist/` output deploys to Cloudflare Pages.
