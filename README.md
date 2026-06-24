# DataEngUtils

All-in-one native toolbox for data engineers — format SQL, inspect Parquet, convert CSVs, debug Cron schedules, and more. Built with **Tauri 2**, **React**, and **Rust**.

## Prerequisites

Install these before running the app locally:

| Tool | Version | Install |
|---|---|---|
| Node.js | 20+ | [nodejs.org](https://nodejs.org/) |
| Rust | stable (1.77+) | [rustup.rs](https://rustup.rs/) |
| macOS | 12+ | Primary dev target |

Verify your setup:

```bash
node --version
npm --version
rustc --version
cargo --version
```

## Quick start (first time)

```bash
# 1. Clone the repo
git clone <repo-url>
cd DataEngUtils

# 2. Install frontend dependencies
npm install

# 3. Run the app in dev mode
npm run tauri dev
```

This starts the Vite dev server and opens a native macOS window. Hot reload is enabled for frontend changes; Rust changes trigger a backend rebuild.

## Local development

### Full app (recommended)

Run the Tauri desktop app with React + Rust:

```bash
npm run tauri dev
```

- Frontend: `http://localhost:1420` (Vite, proxied inside the Tauri window)
- Rust backend: recompiles automatically when `src-tauri/` changes
- The header shows the `ping` response to confirm the Rust bridge is working

### Frontend only

Run just the React UI in the browser (no Tauri APIs like file dialogs or Rust commands):

```bash
npm run dev
```

Open [http://localhost:1420](http://localhost:1420) in your browser.

### Production build (local)

Build an unsigned macOS `.app` and `.dmg`:

```bash
npm run tauri build
```

Output:

```
src-tauri/target/release/bundle/macos/DataEngUtils.app
src-tauri/target/release/bundle/dmg/DataEngUtils_0.1.0_aarch64.dmg
```

## Useful commands

| Command | Description |
|---|---|
| `npm run tauri dev` | Run desktop app in dev mode |
| `npm run tauri dev` | Alias to run the Tauri app (React + Rust, hot reload) |
| `npm run dev` | Run frontend only (browser) |
| `npm run tauri build` | Build production `.app` + `.dmg` |
| `npm run build` | Build frontend assets only |
| `npm run lint` | ESLint on `src/` |
| `npm run typecheck` | TypeScript check |
| `npm run test` | Run unit tests (Vitest) |
| `cd src-tauri && cargo check` | Verify Rust compiles |
| `cd src-tauri && cargo clippy -- -D warnings` | Rust linter |
| `cd src-tauri && cargo test` | Rust unit tests |

## Project layout

```
src/              React frontend (tools, components, lib)
src-tauri/        Rust backend (Tauri commands, plugins)
.github/workflows CI (lint, typecheck, cargo check, clippy)
plan.md           Full product roadmap and milestones
```

## Troubleshooting

**Port 1420 already in use**

```bash
lsof -i :1420
kill -9 <PID>
npm run tauri dev
```

**Rust / Cargo errors after pulling changes**

```bash
cd src-tauri && cargo clean && cd ..
npm run tauri dev
```

**Fresh install from scratch**

```bash
rm -rf node_modules dist src-tauri/target
npm install
npm run tauri dev
```

## License

MIT — see [LICENSE](./LICENSE).

For the full roadmap, see [plan.md](./plan.md).
