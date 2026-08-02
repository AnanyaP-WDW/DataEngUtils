# AGENTS.md

## Commands

| What | Command |
|---|---|
| Desktop dev (full Tauri app) | `npm run tauri dev` |
| Frontend-only dev (no Rust backend) | `npm run dev` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Tests (all) | `npm run test` |
| Single test file | `npx vitest run src/lib/license.test.ts` |
| Rust check | `cd src-tauri && cargo check` |
| Rust clippy | `cd src-tauri && cargo clippy -- -D warnings` |
| Universal macOS build | `npm run tauri build -- --target universal-apple-darwin` |
| Generate a test license key | `npm run license:key` |

Before opening a PR: `npm run lint && npm run typecheck && npm run test` + `cd src-tauri && cargo clippy -- -D warnings`.

## Architecture

Tauri 2 + React 18 + TypeScript + Vite + Tailwind v4. **macOS-only** (universal Intel+ARM binary).

Two tool registries — adding a tool requires editing **both**:
- `src/lib/tools.ts` — metadata: `id`, `name`, `category`, `tier` (`"free"|"pro"`), `keywords`. This is the source of truth for Demo/Pro locking.
- `src/lib/tool-registry.ts` — maps `id` → React component.

Each tool is a folder `src/tools/<id>/` (component + `format.ts` + tests). Rust-powered tools live in `src-tauri/src/commands/` (only Parquet ops + Gzip; everything else is JS in the frontend).

App entry: `src/App.tsx` → `src/lib/tool-registry.ts` → `src/tools/<id>/`.

## Gotchas

- **`.gitignore` uses `/test/` (root-anchored), not bare `test/`.** Bare `test/` hides `src/test/` at any depth and broke CI for weeks. Do not change it.
- **`src/test/license-keys.ts` must be tracked by git.** It's a test helper (test-only Ed25519 key, not sensitive). If typecheck fails with "Cannot find module '../test/license-keys'", it's untracked.
- **`jose` is aliased to its browser build** in `vite.config.ts` — Tauri runs in a WebView (Web Crypto, not Node crypto). Don't remove the alias.
- **Rust CI runs on `macos-latest`**, not Ubuntu. Tauri needs macOS system frameworks (WebKit/GTK/GLib). The frontend job stays on Ubuntu.
- **Default app view is a home panel** (`activeToolId: null`), not a specific tool. Don't default to `sql-formatter` or any tool.
- **Vitest runs in `node` environment**, not jsdom. Tests import Tauri plugins via `vi.mock`.

## Release flow

`release.yml` triggers on `v*` tags. Without Apple signing secrets it produces an unsigned DMG (for test tags like `v0.1.1-test`). Real signed/notarized releases need T3.1/T3.2/T3.5 secrets configured.

## Plans & specs

- `plan.md` — milestone tracker (Phases 0–5). Update checkboxes as tasks complete.
- `demo_pro_plan.md` — Demo/Pro gating spec.
- `design_spec.md` — design system.
- `CONTRIBUTING.md` — build/universal-binary instructions.
