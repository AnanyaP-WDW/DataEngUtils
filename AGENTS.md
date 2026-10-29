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
| Generate a test license key | `npm run license:key` |

Before opening a PR: `npm run lint && npm run typecheck && npm run test`, plus
`cd wasm && cargo clippy --all-targets -- -D warnings`. Once the engine is built,
also run `npm run test:e2e`.

## Architecture

React 18 + TypeScript + Vite + Tailwind v4. **100% client-side** — everything
runs in the browser; no server, and no data leaves the device. Browser baseline:
Chrome ≥ 137 / Firefox ≥ 129 (Ed25519 WebCrypto for licence checks).

- **Engine:** `wasm/` is a Rust crate (`arrow-rs` + `apache-avro`) compiled to
  `wasm32-unknown-unknown`. `src/lib/engine.ts` is the typed client;
  `src/workers/engine.worker.ts` loads the wasm once and handles RPC. File tools
  send `Uint8Array`s and receive bytes back, so parsing never blocks the UI.
- **Two tool registries** — adding a tool means editing **both**:
  - `src/lib/tools.ts` — metadata (`id`, `name`, `category`, `tier`, `keywords`);
    the source of truth for Demo/Pro locking.
  - `src/lib/tool-registry.ts` — maps `id` → React component.
- Each tool is a folder `src/tools/<id>/`. Pure-JS tools use `format.ts`; the 5
  Parquet/Avro file tools call the WASM engine.
- App entry: `src/App.tsx` → `src/lib/tool-registry.ts` → `src/tools/<id>/`.

## Gotchas

- **`.gitignore` uses `/test/` (root-anchored)**, not bare `test/`. Do not change
  it. Cross-engine fixtures live in `e2e/fixtures/`.
- **`src/test/license-keys.ts` must be tracked by git** — it holds a *test-only*
  Ed25519 key that is deliberately different from the production public key in
  `src/lib/license/constants.ts`, so a committed private key can never sign
  licences a real build accepts. Tests inject `TEST_PUBLIC_JWK` where a key must
  verify; the production key is only ever used through the default argument. If
  typecheck fails with "Cannot find module '../test/license-keys'", it's
  untracked.
- **Licensing is offline-first except revocation.** `licensed` is derived from the
  stored signed key on every read, never from the stored boolean; the only
  network call is a 24-hour SHA-256 hash check against `dataengutils.com`,
  allowed by `connect-src` in `public/_headers`. Never add a runtime or build
  key override — e2e substitutes `TEST_PUBLIC_JWK` in the served bundle. See
  `LICENSE-KEYS.md`.
- **`jose` is aliased to its browser build** in `vite.config.ts` (Web Crypto, not
  Node crypto). Don't remove the alias.
- **`@engine` is a Vite alias to `wasm/pkg/dataengutils_engine.js`.** TypeScript
  resolves it through the ambient `declare module "@engine"` in
  `src/vite-env.d.ts`, so `npm run typecheck` works without a built `pkg/`.
- **`wasm/pkg` and `wasm/target` are gitignored build artifacts.** Run
  `npm run wasm:build` before `npm run build` and `npm run test:e2e`.
- **Default app view is a home panel** (`activeToolId: null`), not a specific
  tool. Don't default to `sql-formatter` or any tool.
- **Vitest runs in the `node` environment**, not jsdom. Browser-only behaviour
  (workers, clipboard, downloads) is covered by Playwright E2E.

## Deployment

The static `dist/` build targets Cloudflare Pages. `wasm/README.md` records the
engine's host contract, artifact size budget, and the wasm-capable-clang
requirement.

## Plans & specs

- `browser_plan.md` — the current plan (browser conversion, chunks 0–8).
- `plan.md` — historical Tauri milestone tracker; superseded by `browser_plan.md`.
- `demo_pro_plan.md` — Demo/Pro gating spec.
- `design_spec.md` — design system.
- `CONTRIBUTING.md` — build/test instructions.
