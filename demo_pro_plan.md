# DataEngUtils — Demo / Pro Edition Plan

This document specifies the **Demo vs Pro** business model and its implementation. It is the single source of truth for tool gating. It is written so a single engineer (or an agent loop) can execute it milestone by milestone.

---

## 1. Model Overview

DataEngUtils ships as **one app binary with two runtime modes**, switched by license state:

- **Demo** — default when there is **no valid active license**. ~10 tools are free; the rest are **locked**.
- **Pro** — unlocked when a **valid license** is active. **All** tools usable.

### Why one binary, not two apps

The user's mental model is "two apps (demo + pro)". The recommended implementation is **one binary, two modes**, because:

1. The licensing/activation system already toggles state at runtime — activation flips Demo → Pro instantly with no re-download.
2. One codebase, one notarized DMG, one auto-update channel — no drift, no double maintenance.
3. A paying customer should never have to hunt for a different download; they paste a key and the same app unlocks.

"Demo" and "Pro" are therefore **modes**, not separate builds.

### What counts as unlicensed

Any non-valid state is treated as **Demo**: missing, invalid, expired, revoked, or tampered license.

---

## 2. Tool Tiers (single source of truth)

Each tool definition carries `tier: "free" | "pro"`. This field is the only place that decides gating.

### Free in Demo (16)

| # | Tool | id | Category |
|---|---|---|---|
| 1 | SQL Formatter | `sql-formatter` | format |
| 2 | JSON Format / Validate | `json-formatter` | format |
| 3 | YAML ↔ JSON | `yaml-json` | convert |
| 4 | Unix Timestamp / Timezone | `timestamp-converter` | convert |
| 5 | Cron Expression Parser | `cron-parser` | inspect |
| 6 | JWT Debugger | `jwt-debugger` | inspect |
| 7 | Regex Tester | `regex-tester` | inspect |
| 8 | Base64 Encode / Decode | `base64` | encode |
| 9 | URL Encode / Decode | `url-encode` | encode |
| 10 | Parquet Inspector (viewer) | `parquet-inspector` | inspect |
| 11 | Connection String Parser | `connection-string-parser` | inspect |
| 12 | UUID Generator | `uuid-generator` | generate |
| 13 | Text Diff Checker | `text-diff` | inspect |
| 14 | JSONL Inspector | `jsonl-inspector` | inspect |
| 15 | Hash Generator | `hash-generator` | generate |
| 16 | Data Type Inspector | `data-type-inspector` | inspect |

### Locked in Demo / Pro-only (13)

| # | Tool | id | Category |
|---|---|---|---|
| 1 | JSON → CREATE TABLE | `json-to-ddl` | convert |
| 2 | JSON → SQL INSERT | `json-to-insert` | convert |
| 3 | Avro File Inspector | `avro-file-inspector` | inspect |
| 4 | CSV → Parquet | `csv-to-parquet` | convert |
| 5 | Parquet → CSV | `parquet-to-csv` | convert |
| 6 | Merge CSVs → Parquet | `merge-csvs-to-parquet` | convert |
| 7 | Avro Schema Validator | `avro-schema-validator` | inspect |
| 8 | Test Data Generator | `test-data-generator` | generate |
| 9 | Mock SQL Data | `mock-sql-data` | generate |
| 10 | CSV → CREATE TABLE | `csv-to-ddl` | convert |
| 11 | dbt YAML Validator | `dbt-yaml-validator` | format |
| 12 | JSON Schema Validator | `json-schema-validator` | format |
| 13 | SQL Query Explainer | `sql-query-explainer` | inspect |

**Principle:** view/parse/transform single snippets are **free** (acquisition + SEO);
tools that produce a real data artifact — Parquet/Avro conversions, DDL/INSERT
generation, mock/test data — are **paid**. Everything else (validators, the SQL
explainer) stays paid as a professional-workflow tool.

**Parquet rule:** only the **Parquet Inspector/viewer** is free; every Parquet
**conversion** tool is Pro-only. The free inspector is the hook — inspect a real
file, then pay to act on it.

> Future tools default to `pro` unless explicitly added to the free list, so the demo set stays curated as the inventory grows.

---

## 3. UX Behavior

### Sidebar
- While in **Demo**, every locked tool shows a trailing **lock icon (🔒)**.
- In **Pro**, no locks are shown anywhere.
- Locked tools remain visible and selectable (they are previewable, not hidden).

### Selecting a locked tool (Demo)
1. The tool window **opens and renders** normally (title, options, panes).
2. The **license modal** appears immediately.
3. **Close** dismisses the modal but the tool stays **non-functional**.
4. Any attempt to **type into the input**, **paste**, or **drop/upload a file** **re-opens the modal** and the input is rejected.
5. Net effect: a locked tool can be looked at but never used until activation.

### Free tools (Demo)
- Behave exactly as today (fully usable).
- Watermark after 30 copy/export actions.
- Periodic license nudge every 10 copy/export actions while unlicensed.

### Pro mode
- All tools fully usable, no locks, no watermark, no nudges.

### The modal (shared component)
One native modal is reused for both the periodic nudge and the locked-tool gate. Copy:

```
You are using the demo version of DataEngUtils.
Please consider buying a license to unlock all features.
30-day money back guarantee. No question asked.

[Manage License]  [Restore Purchase]  [Buy License ↗]
                    [Close]
```

- **Manage License** → open Settings → License.
- **Restore Purchase** → restore flow (opens pricing/license page until the payment backend exists).
- **Buy License** → open `https://dataengutils.com/pricing`.
- **Close** → dismiss the current modal only.

---

## 4. Technical Design

### 4.1 Tier metadata
- Extend `ToolDefinition` in `src/lib/tools.ts` with `tier: "free" | "pro"`.
- Add a helper `FREE_TOOL_IDS` set or derive from the `tier` field.
- `isToolLocked(toolId, licensed): boolean` → `!licensed && tierOf(toolId) === "pro"`.

### 4.2 License state
- Reuse the existing `LicenseState.licensed` from `src/lib/license.ts` / `license-context.tsx`.
- No new persistence needed; locking is a pure function of `licensed` + tool tier.

### 4.3 Shared modal
- `LicenseModal` is the presentational component with the Section 3 copy and buttons.
- `LicenseNudge` is a thin wrapper that connects `LicenseModal` to license context state.
- Two callers:
  - periodic nudge via `openLicenseModal("nudge")` after copy/export,
  - locked-tool gate via `openLicenseModal("locked")` (MDP_4).
- License context exposes `openLicenseModal(reason)`, `closeLicenseModal()`, `licenseModalOpen`, and `licenseModalReason`.

### 4.4 Locked-tool gate
- A `useToolLock(toolId)` hook returns `{ locked, requireUnlock(): boolean }`.
  - `requireUnlock()` returns `true` if usable; if locked, it opens the modal and returns `false`.
- Wire interception at the shared input boundaries so no per-tool rewrites are needed:
  - `ToolShell` input `onChange` / paste → call `requireUnlock()` first; block if locked.
  - `FileDropZone` / `FileToolZone` browse + drop → call `requireUnlock()` first; block if locked.
- On opening a locked tool, open the modal once (effect on mount when `locked`).

### 4.5 Sidebar lock icon
- `Sidebar` receives `licensed`; render 🔒 when `isToolLocked(tool.id, licensed)`.

---

## 5. Milestones (agent-loop ready)

Do not advance until every exit condition of the current milestone is checked.

### MDP_1: Tier Metadata & Locking Logic
**Scope:** `src/lib/tools.ts` (+ small helper, unit tests).
**Exit Conditions:**
- [x] `ToolDefinition` has a `tier: "free" | "pro"` field; all 29 tools are tagged per Section 2.
- [x] Exactly 16 tools are `free`; `parquet-inspector` is free; all 3 Parquet conversion tools are `pro`.
- [x] `isToolLocked(toolId, licensed)` returns correct values (unit-tested: free→never locked, pro→locked only when unlicensed).
- [x] `npm run typecheck`, `npm run lint`, and `npm test` pass.

### MDP_2: Sidebar Lock Affordance
**Scope:** `Sidebar.tsx`, `App.tsx` (pass `licensed`).
**Exit Conditions:**
- [x] In Demo, every Pro tool shows a trailing lock icon; free tools show none.
- [x] In Pro (licensed), no lock icons render anywhere.
- [x] Locked tools remain selectable.
- [x] Typecheck/lint pass.

### MDP_3: Shared License Modal
**Scope:** refactor `LicenseNudge.tsx` into a reusable modal + context opener.
**Exit Conditions:**
- [x] A single modal component renders the Section 3 copy and buttons.
- [x] The existing periodic nudge still triggers every 10 unlicensed uses via the shared modal.
- [x] `openLicenseModal()` is callable from the license context.
- [x] Typecheck/lint/tests pass.

### MDP_4: Locked-Tool Gate
**Scope:** `useToolLock` hook, `ToolShell`, `FileDropZone`, `FileToolZone`.
**Exit Conditions:**
- [x] Opening a locked tool renders its UI and immediately shows the modal.
- [x] Closing the modal leaves the tool visible but non-functional.
- [x] Typing/pasting in the input re-opens the modal and rejects the input.
- [x] Dropping/Browsing a file on a locked tool re-opens the modal and rejects the file.
- [x] Free tools are completely unaffected.
- [x] Activating a valid license removes all locks and gates without restart.
- [x] Typecheck/lint/tests pass.

### MDP_5: Pro Verification & QA
**Scope:** manual + automated checks.
**Exit Conditions:**
- [x] With a valid test license: all 29 tools usable, zero locks, zero modals, zero watermark.
- [x] Without a license: exactly the 16 free tools usable; 13 locked tools gated as specified.
- [x] Dev reset (existing QA shortcut) returns the app to Demo for re-testing.
- [x] Full `npm test` suite green.

---

## 6. Out of Scope (covered elsewhere)
- Payment provider (Paddle), license issuance, email delivery, and the revocation server — see `plan.md` §8/§9 and the website/payments milestone.
- Visual/native styling system — see `design_spec.md`.
