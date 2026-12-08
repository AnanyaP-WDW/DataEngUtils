# AGENTS.md

## Commands

| What | Command |
|---|---|
| Dev server | `npm run dev` |
| Production build | `npm run build` |
| Preview the production build | `npm run preview` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Unit tests (Vitest) | `npm run test` |
| Single test file | `npx vitest run src/lib/files.test.ts` |
| E2E (Playwright, chromium + firefox) | `npm run test:e2e` |
| Build the WASM engine | `npm run wasm:build` |
| WASM integration test (loads `pkg/`) | `npm run test:wasm` |
| Rust engine tests | `cd wasm && cargo test` |
| Rust clippy | `cd wasm && cargo clippy --all-targets -- -D warnings` |
| WASM browser boundary tests | `cd wasm && wasm-pack test --headless --chrome` (or `--firefox`) |

Before opening a PR: `npm run lint && npm run typecheck && npm run test`, plus
`cd wasm && cargo clippy --all-targets -- -D warnings`. Once the engine is built,
also run `npm run test:e2e`.

## Architecture

React 18 + TypeScript + Vite + Tailwind v4. **100% client-side** — everything
runs in the browser; no server, and no data leaves the device. Licensed under
**GNU AGPL-3.0-only** with a CLA ([CLA.md](./CLA.md)) for commercial dual
licensing ([COMMERCIAL.md](./COMMERCIAL.md)).

- **Engine:** `wasm/` is a Rust crate (`arrow-rs` + `apache-avro`) compiled to
  `wasm32-unknown-unknown`. `src/lib/engine.ts` is the typed client;
  `src/workers/engine.worker.ts` loads the wasm once and handles RPC. File tools
  send `Uint8Array`s and receive bytes back, so parsing never blocks the UI.
- **Two tool registries** — adding a tool means editing **both**:
  - `src/lib/tools.ts` — metadata (`id`, `name`, `category`, `keywords`).
  - `src/lib/tool-registry.ts` — maps `id` → React component.
- Each tool is a folder `src/tools/<id>/`. Pure-JS tools use `format.ts`; the
  Parquet/Avro file tools call the WASM engine through `src/lib/engine.ts`.
- App entry: `src/App.tsx` → `src/lib/tool-registry.ts` → `src/tools/<id>/`.

## Gotchas

- **`.gitignore` uses `/test/` (root-anchored)**, not bare `test/`. Do not change
  it. Cross-engine fixtures live in `e2e/fixtures/`.
- **Telemetry is strictly opt-in at build time.** `vite.config.ts` only injects
  the Plausible script when `VITE_PLAUSIBLE_DOMAIN` and
  `VITE_PLAUSIBLE_SCRIPT_URL` are set (as in `.github/workflows/deploy.yml`).
  Default and self-hosted builds make **zero** off-origin network requests, and
  `e2e/test-fixtures.ts` enforces this on every E2E test.
- **`jose` is aliased to its browser build** in `vite.config.ts` (Web Crypto, not
  Node crypto) — used by `src/tools/jwt-debugger/decode.ts`. Don't remove the
  alias.
- **`@engine` is a Vite alias to `wasm/pkg/dataengutils_engine.js`.** TypeScript
  resolves it through the ambient `declare module "@engine"` in
  `src/vite-env.d.ts`, so `npm run typecheck` works without a built `pkg/`.
- **`wasm/pkg` and `wasm/target` are gitignored build artifacts.** Run
  `npm run wasm:build` before `npm run build` and `npm run test:e2e`.
- **Default app view is a home panel** (`activeToolId: null`), not a specific
  tool. Don't default to `sql-formatter` or any tool.
- **Vitest runs in the `node` environment**, not jsdom. Browser-only behaviour
  (workers, clipboard, downloads) is covered by Playwright E2E.
- **AGPLv3 §13 notice:** Keep the source repository link visible in the app
  footer (`src/App.tsx`) and Settings → About (`src/components/SettingsPanel.tsx`).

## Deployment & Self-Hosting

- `npm run build` emits a static `dist/` build targeting Cloudflare Pages (or
  any static web host).
- `Dockerfile` + `docker/nginx.conf` + `docker-compose.yml` provide a
  zero-outbound static container for self-hosting.
- `wasm/README.md` records the engine's host contract, artifact size budget, and
  the wasm-capable-clang requirement.
