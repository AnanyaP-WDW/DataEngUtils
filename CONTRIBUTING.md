# Contributing to DataEngUtils

Thanks for your interest in contributing to DataEngUtils!

## Contributor License Agreement (CLA)

DataEngUtils is dual-licensed under **GNU AGPL-3.0** and commercial license terms (see [COMMERCIAL.md](./COMMERCIAL.md)).

**Before your pull request can be merged, you must agree to the terms in [CLA.md](./CLA.md).** Check the CLA box in the pull request template (or include `I agree to the terms in CLA.md.` in your PR description).

## Getting started

1. Fork and clone the repository.
2. Run `npm install`.
3. Build the WASM engine once: `npm run wasm:build` (required for the Parquet/Avro tools).
4. Start development with `npm run dev` and open the printed localhost URL.

The app is 100% client-side. Everything — including Parquet and Avro parsing — runs in the browser; there is no server and no data leaves the device.

### Building the WASM engine

The Parquet and Avro tools run on a Rust engine (`wasm/`, built on `arrow-rs` and `apache-avro`) compiled to WebAssembly. Prebuilt output is not committed, so build it once:

```bash
npm run wasm:build
```

This requires a Rust toolchain (`wasm32-unknown-unknown` target), `wasm-pack`, and a wasm-capable `clang` (because `zstd-sys` compiles C). See [wasm/README.md](./wasm/README.md) for the host contract, artifact size budget, and macOS Homebrew LLVM setup.

## Before opening a PR

Ensure all checks pass locally:

```bash
npm run lint
npm run typecheck
npm run test
npm run wasm:build && npm run test:wasm && npm run test:e2e
cd wasm && cargo test && cargo clippy --all-targets -- -D warnings
```

## Code conventions

- Match the existing file layout under `src/tools/`, `src/components/`, and `src/lib/`.
- Adding a tool requires registering it in both `src/lib/tools.ts` (metadata) and `src/lib/tool-registry.ts` (React component).
- Prefer pure functions in a tool's `format.ts` (or `src/lib/`) with Vitest unit tests.
- All Parquet/Avro tools call the WASM engine through `src/lib/engine.ts`. Do not import from `wasm/pkg` directly.
- Keep everything client-side: no backend calls, no file uploads, and no third-party network requests in default/self-hosted builds.
- Keep changes focused — one tool or feature per PR when possible.

## Testing

- **Unit tests:** Vitest in the `node` environment (`src/**/*.test.ts`).
- **E2E tests:** Playwright against the production build in Chromium + Firefox (`e2e/*.spec.ts`). A network guard fails any test that makes an off-origin request.
- **Rust / WASM engine:** `cd wasm && cargo test` (host oracle vs `e2e/fixtures`), plus `npm run test:wasm` and `wasm-pack test`.

## Deployment & Self-Hosting

`npm run build` emits a static `dist/` directory that can be hosted on any static host (Cloudflare Pages, GitHub Pages, Netlify, S3, nginx) or via the included `Dockerfile` and `docker-compose.yml`.
