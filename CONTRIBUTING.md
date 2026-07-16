# Contributing to DataEngUtils

Thanks for your interest in contributing.

## Getting started

1. Fork and clone the repository.
2. Run `npm install`.
3. Start development with `npm run tauri dev`.

## Before opening a PR

Ensure all checks pass locally:

```bash
npm run lint
npm run typecheck
cd src-tauri && cargo check && cargo clippy -- -D warnings
```

## Code conventions

- Match existing file layout under `src/tools/`, `src/components/`, and `src/lib/`.
- Rust file I/O tools live in `src-tauri/src/commands/`.
- Text/schema tools stay in the React frontend unless they need native file access.
- Keep changes focused — one tool or one milestone slice per PR when possible.

## Milestone workflow

Work follows the ordered milestones in [plan.md](./plan.md). Do not skip ahead without meeting exit criteria for the current milestone.

## Building a universal macOS binary

One `.app` / `.dmg` covering both Intel and Apple Silicon:

```bash
rustup target add x86_64-apple-darwin aarch64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

Verify both slices are present:

```bash
file src-tauri/target/universal-apple-darwin/release/bundle/macos/DataEngUtils.app/Contents/MacOS/DataEngUtils
# → Mach-O universal binary with 2 architectures: [x86_64] [arm64]
```

Output bundles land in `src-tauri/target/universal-apple-darwin/release/bundle/`.
