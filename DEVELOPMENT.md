# Building, Running & Testing DataEngUtils

DataEngUtils is a 100% client-side web app (React + TypeScript + Vite) with a
Rust → WebAssembly engine (arrow-rs + apache-avro) for the Parquet/Avro tools.
Nothing is uploaded; the whole app is static files.

This guide covers local setup, running the dev server, and every test suite.
For architecture see [`AGENTS.md`](./AGENTS.md); for the migration plan see
[`browser_plan.md`](./browser_plan.md).

---

## Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Node.js | 20+ | everything |
| npm | 10+ | everything |
| Rust (cargo) | stable | building the WASM engine |
| a wasm-capable `clang` | — | building the engine (`zstd-sys` compiles C) |
| `wasm-pack` | 0.13+ | building the engine |
| `wasm-tools` | optional | validating/size-checking the artifact |
| Playwright browsers | — | E2E tests (installed on demand) |

Browser baseline: **Chrome ≥ 137 / Firefox ≥ 129** (Ed25519 WebCrypto for
licence checks).

Install the toolchain:

```bash
# Rust + wasm target
rustup target add wasm32-unknown-unknown

# wasm-pack + wasm-tools (macOS, via Homebrew)
brew install wasm-pack wasm-tools
#   or: cargo install wasm-pack

# macOS: zstd needs a wasm-capable clang (Apple clang has no wasm backend)
brew install llvm
```

On macOS the engine's `.cargo/config.toml` points
`CC_wasm32_unknown_unknown` at `/opt/homebrew/opt/llvm/bin/clang`. If your clang
lives elsewhere (e.g. Linux CI), override it:

```bash
export CC_wasm32_unknown_unknown="$(which clang)"
```

See [`wasm/README.md`](./wasm/README.md) for the engine's host contract, size
budget, and the Firefox/geckodriver note.

---

## Install

```bash
npm install
```

## Build the WASM engine

The Parquet/Avro tools call a Rust engine compiled to WebAssembly. `wasm/pkg`
is a build artifact and is **not** committed, so build it before `npm run build`
or the E2E tests:

```bash
npm run wasm:build     # wasm-pack build wasm --release --target web
```

Output lands in `wasm/pkg/` (gitignored). It takes about a minute.

> `npm run build`, `npm run preview`, and `npm run test:e2e` all need
> `wasm/pkg`. `npm run test:e2e` builds it automatically via `pretest:e2e`.

## Run (development)

```bash
npm run dev            # Vite dev server → http://localhost:5173
```

Hot reload is enabled. Open the printed URL.

## Build & preview (production)

```bash
npm run build          # tsc (typecheck) && vite build → dist/
npm run preview        # serve dist/ → http://localhost:4173
```

`dist/` is a static bundle (HTML/CSS/JS + the `.wasm` asset + a service worker)
and is what gets deployed (Cloudflare Pages).

---

## Test

### Unit tests (Vitest)

```bash
npm run test           # one-shot
npm run test:watch     # watch mode
npx vitest run src/lib/files.test.ts   # a single file
```

Runs in the `node` environment against pure logic (`src/**/*.test.ts`).

### WASM engine integration (Vitest)

Requires `wasm/pkg`:

```bash
npm run wasm:build
npm run test:wasm      # loads pkg/ with initSync and exercises the engine
```

### Rust engine tests

```bash
cd wasm
cargo test                                   # cross-engine oracle vs e2e/fixtures
cargo clippy --all-targets -- -D warnings    # lint
wasm-pack test --headless --chrome           # browser boundary tests
wasm-pack test --headless --firefox
wasm-tools validate --features=wasm2 pkg/*.wasm
```

### End-to-end (Playwright)

Runs the production build against Chromium **and** Firefox, with an off-origin
network guard and a console-error guard on every test.

```bash
npm run test:e2e                 # builds the engine, then runs all specs
npx playwright test a11y         # one spec
npx playwright test --project=firefox
npx playwright test --headed     # watch it run
```

First time only, install browsers:

```bash
npx playwright install chromium firefox
```

Covered: every one of the 29 tools, the 5 Parquet/Avro file tools (uploads +
downloads + a round trip), licence flow, PWA offline, CSP, responsive layout,
and an axe accessibility audit.

### Lint & typecheck

```bash
npm run lint           # eslint src --max-warnings 0
npm run typecheck      # tsc --noEmit
```

### Performance budget (Lighthouse)

Requires a production build:

```bash
npm run build
npm run lighthouse     # asserts Perf >= 90, A11y >= 95, Best Practices >= 95
```

Set `CHROME_PATH` if Lighthouse can't find a browser (it auto-detects Playwright's
Chromium and system Chrome).

### Visual screenshots

```bash
npm run screenshots    # home + every tool, light/dark, chromium/firefox → screenshots/
```

---

## Pre-PR checklist

```bash
npm run lint
npm run typecheck
npm run test
npm run wasm:build && npm run test:e2e
cd wasm && cargo clippy --all-targets -- -D warnings
```

---

## Troubleshooting

**`npm run build` fails with a missing `@engine` / `wasm/pkg` error**
Build the engine first: `npm run wasm:build`.

**`zstd-sys` / `cc` build error for wasm**
No wasm-capable clang. Install LLVM (`brew install llvm`) or set
`CC_wasm32_unknown_unknown` to a clang that supports `--target=wasm32`.

**Port already in use**
The dev server is on `5173` and preview on `4173`.
`lsof -i :5173` then `kill -9 <PID>`.

**`wasm-pack test --headless --firefox` fails to launch Firefox (macOS)**
The system Firefox may be sandboxed. Create an untracked `wasm/webdriver.json`
pointing at another Firefox, e.g. Playwright's:

```json
{ "moz:firefoxOptions": { "binary": "/path/to/firefox", "args": ["-headless"] } }
```

**Stale build artifacts**
```bash
rm -rf dist wasm/pkg wasm/target node_modules/.vite
npm run wasm:build && npm run build
```
