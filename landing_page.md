# DataEngUtils — Website, Payments & License Server Plan

**Goal:** A full-stack marketing + commerce site on `dataengutils.com` that drives the complete paying-customer flow: **discover → pay → receive license key → activate (offline-capable) → revocation works on refund/cancel.**

This document is the detailed plan for the website and payment/license backend. It supersedes the earlier "Vite SPA" approach in `plan.md` §11.

> **Note (browser pivot):** The app is now a **100% client-side web app**, not a Tauri desktop app — see [`browser_plan.md`](./browser_plan.md). The distribution sections below (DMG, Tauri updater manifest, native-app screenshots) are stale; the payments/licence-server parts still apply.

---

## 1. Decision Summary

| Concern | Choice | Why |
|---|---|---|
| Web framework | **Next.js 14 (App Router)** | Full-stack: SSR/SSG marketing + server routes for APIs in one codebase. Best-in-class SEO (per-tool pages), RSC, image optimization |
| Hosting | **Cloudflare Pages** (via `@opennextjs/cloudflare`) | Free tier generous, global edge, native bindings to D1/R2/KV, custom domain |
| API / backend | **Cloudflare Workers / Pages Functions** | Webhook handler, license verify/activate, download redirects. Runs at the edge, binds to D1/R2/KV |
| Database | **Cloudflare D1** (SQLite) | Relational store for customers, licenses, webhook events, downloads. **R2 is object storage, not a DB** — see note below |
| Object storage | **Cloudflare R2** | App binaries (`.dmg`/`.app.tar.gz`), updater manifests, blog/OG images. Zero egress fees |
| Cache / rate-limit | **Cloudflare KV** | License-validation cache, revocation cache, rate-limit counters for public endpoints |
| Payments | **Dodo Payments** (Merchant of Record) | Handles global VAT/sales tax, **native license keys**, webhooks, no-code hosted checkout. Replaces Paddle |
| Email | **Dodo (built-in)** + optional **Resend** | Dodo emails the license key automatically; Resend for custom domain emails / receipts / resend-license |
| Analytics | **Plausible** | Privacy-friendly, no cookie banner |
| Bot protection | **Cloudflare Turnstile** | On resend-license + contact forms |

> **Important correction on "database (r2?)":** R2 is **object storage** (S3-compatible blobs), not a database. The relational database is **Cloudflare D1** (managed SQLite). This plan uses **D1 for structured data** and **R2 for files/binaries**. KV is used as a fast cache in front of both.

---

## 2. Why Dodo Payments (replaces Paddle)

Dodo Payments is a **Merchant of Record (MoR)** purpose-built for digital/SaaS products. Choosing it removes the two hardest parts of selling a desktop app globally:

1. **Tax/VAT compliance is handled for us.** As MoR, Dodo is the legal seller of record across 190+ countries, 80+ currencies, 30+ payment methods, and remits VAT/sales tax. We never register for VAT.
2. **Native license keys are built in.** Dodo's *License Key entitlement* auto-generates and delivers a unique key per purchase, enforces an activation limit (e.g. `1` per seat), and **auto-revokes on refund/cancellation**. It exposes **public** `activate` / `validate` / `deactivate` endpoints meant to be called directly from desktop apps — no API key needed client-side.

Relevant Dodo capabilities (from [dodopayments.com](https://dodopayments.com/) and [docs.dodopayments.com/features/license-keys](https://docs.dodopayments.com/features/license-keys)):

- **No-code checkout** — hosted checkout / payment links / storefront. We can sell with zero backend if we want (Tier 1 below).
- **License Keys** — activation limit, duration, activation instructions; lifecycle tied to payment/subscription events.
- **Webhooks** — `entitlement_grant.delivered`, `entitlement_grant.revoked`, `payment.succeeded`, `refund.succeeded`, `subscription.*`. Standard-Webhooks signed (HMAC-SHA256).
- **Return URL injection** — the issued `license_key` is appended to our `return_url` (`?license_key=...&email=...`) so the success page can show it immediately.
- **SDKs/adapters** — official Node SDK (`dodopayments`) and a **Next.js adapter**, plus an MCP server.

---

## 3. Two Implementation Tiers

We ship **Tier 1 first** (fastest revenue), then layer in **Tier 2** for control. Both use Dodo + Cloudflare.

### Tier 1 — No-code / minimal backend (MVP, ~1–2 days)
The truly no-code path the user asked about:

- Pricing page links to a **Dodo hosted checkout** (payment link per product).
- Dodo's **License Key entitlement** generates + **emails the key automatically** with activation instructions.
- Desktop app **activates/validates directly against Dodo's public endpoints** (`/licenses/activate`, `/licenses/validate`).
- **Refund auto-disables the key** → next validation fails → revocation is free.
- No D1/Workers strictly required to start selling.

This is the fallback and the launch-day path. Tier 2 adds ownership and polish on top without throwing Tier 1 away.

### Tier 2 — Full-stack on Cloudflare (target architecture)
Adds: our own download hosting (R2), webhook-driven records (D1), license resend, analytics correlation, custom-domain emails, audit log, and a single `/api/license/verify` endpoint we control (the target of the app's weekly ping). This is the rest of this document.

---

## 4. Licensing Model — App ↔ Backend Bridge

The desktop app's existing M2 design is **offline-first** (signed key + weekly online revocation ping). Two ways to bridge that to Dodo; we recommend **Option A**.

### Option A — Dodo for payment, our backend issues the offline license (recommended)
Preserves the app's implemented offline JWT verification with **zero rework**.

```
Dodo checkout ──payment.succeeded webhook──▶ CF Worker /api/dodo/webhook
        │                                          │
        │                                          ├─ verify signature + idempotency
        │                                          ├─ upsert customer + license in D1
        │                                          ├─ mint Ed25519-signed JWT (embeds email, plan, seats, exp)
        │                                          └─ email key via Resend (or rely on Dodo email)
        ▼
Customer pastes key into app ──▶ app verifies JWT offline with embedded public key
        │
        └─ weekly ping ──▶ CF Worker /api/license/verify ──▶ D1 status (active|revoked)
                                                              revoked on refund.succeeded / entitlement_grant.revoked
```

- **Pros:** App stays 100% offline-capable; we own the key format and the revocation list; one verify endpoint.
- **Cons:** We manage the JWT signing key (Worker secret) and the D1 revocation list.

### Option B — Dodo native license keys end-to-end (least code, online activation)
- App calls Dodo's public `/licenses/activate` (binds device, enforces activation limit) then `/licenses/validate` weekly (proxied through our Worker for caching/analytics).
- Revocation is automatic (Dodo disables key on refund).
- **Trade-off:** activation requires being online once; offline grace window must be implemented in the app. This changes M2's verification path.

**Recommendation:** Ship **Option A**. It matches the already-built offline verification and keeps Dodo strictly as payments + webhook + (optional) email. We can adopt Dodo native keys later if we want to drop our JWT signing.

---

## 5. Architecture Diagram

```mermaid
flowchart TD
    subgraph Browser["Visitor / Customer"]
        U[Browser]
    end

    subgraph CF["Cloudflare"]
        P["Pages — Next.js 14 (SSR/SSG)
        landing, pricing, /tools/[slug], blog, docs"]
        W["Workers / Pages Functions (API)
        /api/dodo/webhook
        /api/license/verify
        /api/license/resend
        /api/download/:platform"]
        D[(D1 — SQLite)]
        R[(R2 — binaries, manifests, OG images)]
        KV[(KV — cache + rate limit)]
    end

    subgraph Ext["External"]
        DODO[Dodo Payments — MoR + License Keys]
        RESEND[Resend — email]
        PLAUS[Plausible — analytics]
    end

    U -->|browse| P
    P -->|Buy| DODO
    DODO -->|hosted checkout| U
    DODO -->|signed webhook| W
    W --> D
    W --> RESEND
    W -->|read/write| KV
    P -->|download CTA| W
    W -->|signed redirect| R
    APP[Desktop App] -->|weekly ping| W
    W -->|status| APP
    P -.->|script| PLAUS
```

---

## 6. Project Layout (monorepo `website/`)

```
website/
├── app/                          # Next.js App Router
│   ├── (marketing)/
│   │   ├── page.tsx               # Landing
│   │   ├── pricing/page.tsx
│   │   ├── faqs/page.tsx
│   │   ├── changelog/page.tsx
│   │   ├── docs/[...slug]/page.tsx
│   │   ├── blog/[slug]/page.tsx
│   │   ├── tools/page.tsx         # all tools (SEO index)
│   │   └── tools/[slug]/page.tsx  # per-tool SEO + free in-browser demo
│   ├── (commerce)/
│   │   ├── checkout/page.tsx      # redirect to Dodo / embedded checkout
│   │   ├── success/page.tsx       # reads ?license_key=&email= from return_url
│   │   └── resend/page.tsx        # email lookup → resend key (Turnstile)
│   ├── api/                       # route handlers → run on Workers runtime
│   │   ├── dodo/webhook/route.ts
│   │   ├── license/verify/route.ts
│   │   ├── license/resend/route.ts
│   │   ├── download/[platform]/route.ts
│   │   └── releases/latest/route.ts   # Tauri updater manifest from R2
│   ├── layout.tsx
│   └── globals.css
├── components/                    # shadcn/ui + marketing sections
├── content/                       # MDX: blog, docs, changelog, tool copy
├── lib/
│   ├── db.ts                      # D1 query helpers
│   ├── dodo.ts                    # Dodo SDK + webhook verify
│   ├── license.ts                 # Ed25519 sign/verify (Option A)
│   └── r2.ts                      # signed download helpers
├── public/                        # static assets, sitemap.xml, robots.txt
├── migrations/                    # D1 SQL migrations
├── wrangler.jsonc                 # Cloudflare bindings (D1/R2/KV/secrets)
├── open-next.config.ts            # OpenNext Cloudflare adapter config
├── next.config.mjs
└── package.json
```

---

## 7. Cloudflare Bindings (`wrangler.jsonc`)

```jsonc
{
  "name": "dataengutils-web",
  "compatibility_date": "2026-06-01",
  "compatibility_flags": ["nodejs_compat"],
  "pages_build_output_dir": ".open-next/assets",
  "d1_databases": [
    { "binding": "DB", "database_name": "dataengutils", "database_id": "<id>" }
  ],
  "r2_buckets": [
    { "binding": "RELEASES", "bucket_name": "dataengutils-releases" },
    { "binding": "ASSETS", "bucket_name": "dataengutils-assets" }
  ],
  "kv_namespaces": [
    { "binding": "CACHE", "id": "<kv-id>" }
  ]
}
```

Secrets (set via `wrangler secret put` / Pages dashboard — never committed):

| Secret | Purpose |
|---|---|
| `DODO_API_KEY` | Server-side Dodo SDK calls (read payments, manage keys) |
| `DODO_WEBHOOK_SECRET` | Verify Standard-Webhooks signature |
| `LICENSE_SIGNING_KEY` | Ed25519 private key to mint app JWTs (Option A) |
| `RESEND_API_KEY` | Transactional email |
| `TURNSTILE_SECRET` | Verify Turnstile tokens on resend/contact |

Public (build-time) env: `NEXT_PUBLIC_DODO_CHECKOUT_URL`, `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

---

## 8. D1 Schema (`migrations/0001_init.sql`)

```sql
CREATE TABLE customers (
  id              TEXT PRIMARY KEY,            -- ulid
  dodo_customer_id TEXT UNIQUE,
  email           TEXT NOT NULL,
  name            TEXT,
  created_at      INTEGER NOT NULL             -- epoch ms
);
CREATE UNIQUE INDEX idx_customers_email ON customers(email);

CREATE TABLE licenses (
  id               TEXT PRIMARY KEY,           -- ulid
  customer_id      TEXT NOT NULL REFERENCES customers(id),
  dodo_payment_id  TEXT,
  dodo_subscription_id TEXT,
  dodo_license_key TEXT,                        -- Dodo's key (Option B) or null
  app_jwt          TEXT,                        -- our signed key (Option A)
  plan             TEXT NOT NULL,               -- 'personal' | 'team'
  seats            INTEGER NOT NULL DEFAULT 1,
  status           TEXT NOT NULL DEFAULT 'active', -- active|revoked|refunded|on_hold
  issued_at        INTEGER NOT NULL,
  revoked_at       INTEGER,
  last_validated_at INTEGER
);
CREATE INDEX idx_licenses_customer ON licenses(customer_id);
CREATE INDEX idx_licenses_status ON licenses(status);

CREATE TABLE license_activations (
  id           TEXT PRIMARY KEY,
  license_id   TEXT NOT NULL REFERENCES licenses(id),
  machine_id   TEXT NOT NULL,                  -- app-generated hardware hash
  dodo_instance_id TEXT,                        -- from /licenses/activate (Option B)
  activated_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_activation_unique ON license_activations(license_id, machine_id);

CREATE TABLE webhook_events (
  id            TEXT PRIMARY KEY,              -- dodo event id (idempotency key)
  event_type    TEXT NOT NULL,
  payload_json  TEXT NOT NULL,
  signature_ok  INTEGER NOT NULL,             -- 0/1
  processed_at  INTEGER,
  status        TEXT NOT NULL DEFAULT 'received' -- received|processed|failed
);

CREATE TABLE downloads (
  id          TEXT PRIMARY KEY,
  version     TEXT NOT NULL,
  platform    TEXT NOT NULL,                  -- macos-aarch64 | macos-x86_64
  r2_key      TEXT NOT NULL,                  -- object key in RELEASES bucket
  sha256      TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  signature   TEXT,                           -- Tauri updater signature
  released_at INTEGER NOT NULL,
  is_latest   INTEGER NOT NULL DEFAULT 0
);
```

---

## 9. API Routes (Workers runtime)

All run on the edge with D1/R2/KV bindings via Next.js route handlers (`export const runtime = 'edge'`).

### `POST /api/dodo/webhook`
1. Read `webhook-id`, `webhook-timestamp`, `webhook-signature` headers; verify HMAC-SHA256 with `DODO_WEBHOOK_SECRET` (Standard Webhooks spec — use the `standardwebhooks` lib or manual verify).
2. **Idempotency:** insert `webhook_events` row keyed by `webhook-id`; if it already exists, return `200` immediately.
3. Switch on `event_type`:
   - `payment.succeeded` → upsert customer + create `licenses` row; **Option A:** mint Ed25519 JWT, store in `app_jwt`, email via Resend. **Option B:** Dodo already issued + emailed the key; just record it.
   - `entitlement_grant.delivered` → mark license `active`, store `dodo_license_key`.
   - `refund.succeeded` / `entitlement_grant.revoked` / `subscription.cancelled` → set `status='revoked'`, `revoked_at=now`, purge KV cache for that license.
   - `subscription.on_hold` → `status='on_hold'`.
4. Always return `200` quickly; do heavy work idempotently.

### `POST /api/license/verify`  (target of the app's M2 weekly ping)
- Input: `{ machineId, licenseKey | jwt }`.
- KV cache lookup (`license:<hash>` TTL ~6h) → fall back to D1.
- Returns `{ valid, status, reason, seatsRemaining }`. Revoked/refunded → `valid:false`. Update `last_validated_at`.
- Rate-limited by IP via KV counter.

### `POST /api/license/activate`  (Option B only)
- Proxy to Dodo public `/licenses/activate`; record `license_activations`. Enforce per-license seat count.

### `POST /api/license/resend`
- Turnstile-verified email lookup → resend the key via Resend. KV rate-limit (e.g. 3/hour/email).

### `GET /api/download/[platform]`
- Look up latest `downloads` row → return a short-lived signed redirect to the R2 object (or stream it). Increment a Plausible custom event / D1 counter.

### `GET /api/releases/latest`
- Serve the **Tauri updater manifest** (`{ version, notes, pub_date, platforms: { "darwin-aarch64": { signature, url } } }`) built from R2 + `downloads`. Integrates with desktop M8 updater; the app's updater endpoint points here.

---

## 10. Pages & Route Map

```
/                    Landing (DevUtils-style long-scroll marketing page)
/pricing             Pricing cards → Dodo checkout
/demo                Live in-browser demos hub (links to /tools/[slug] demos)
/tools               All 53 tools (SEO index + category filters)
/tools/[slug]        Programmatic SEO page + free in-browser demo + download CTA
/changelog           MDX release notes (SSG)
/docs/[...slug]      MDX docs (SSG)
/blog/[slug]         MDX blog (SSG)
/faqs                FAQ accordion (+ FAQ JSON-LD)
/success             Post-checkout: reads ?license_key=&email= from Dodo return_url
/resend              Resend license by email
```

Detailed **design**, **programmatic SEO**, and **marketing copy** plans are in §11–§13 below.

---

## 11. Design & UI/UX (DevUtils-inspired)

**Reference:** [DevUtils.com](https://devutils.com/) — the gold-standard landing page for a native macOS developer toolbox. We adopt its **information architecture, section rhythm, and conversion patterns**, adapted for **data engineers** and DataEngUtils' differentiators (Parquet/CSV file tools, dbt/Snowflake/BigQuery context, offline privacy).

> **Principle:** DevUtils sells *"stop pasting sensitive data into random websites."* DataEngUtils sells *"stop uploading production CSVs and Parquet files to sketchy online converters."* Same emotional hook, sharper niche.

### 11.1 What to copy from DevUtils (and what to change)

| DevUtils pattern | DataEngUtils adaptation |
|---|---|
| Long-scroll single-page landing with anchor sections | Same — `/` is the primary conversion page; other routes are supporting |
| Sticky top nav: Demo · FAQs · Changelog · Pricing · **Download** | Same nav items; add **Tools** link to `/tools` index |
| Hero badge: "Fully supports Apple M-series & macOS Tahoe" | Badge: **"Native on Apple Silicon · macOS 13+"** (update per release) |
| H1: "All-in-one Toolbox for Developers" | H1: **"All-in-one Toolbox for Data Engineers"** |
| 3 hero bullets + star rating + primary Download CTA | 3 bullets + rating placeholder + Download; secondary **Homebrew** one-liner |
| Large app screenshot / autoplay video in hero | Hero screenshot of sidebar + Parquet Inspector or CSV→Parquet tool |
| Logo strip: "Trusted by 10,000+ …" | Logo strip: data/platform logos (dbt, Snowflake, Databricks, AWS, etc.) — only with permission or generic "Used by data teams at …" |
| Testimonial carousel (photo, name, title, quote) | Same component; launch with 3–6 real quotes (beta users) |
| Alternating **video + copy** feature blocks with emoji headings | Same layout; swap DevUtils categories for **our 5 tool categories** (§11.3) |
| "Smart Detection" clipboard section with examples | **Smart Clipboard** section with data-specific examples (JSON schema, cron, connection string, base64 Parquet magic bytes) |
| "What's in the box?" categorized tool grid | **53 tools** in 5 collapsible category panels (synced from tool registry) |
| Terminal `brew install` block (monospace, copy button) | `brew install dataengutils` — identical UX |
| Latest release snippet on landing | Pull latest version from `content/changelog/` or `/api/releases/latest` |
| Footer: License · Legal · Contact · Compare | Same structure; add **Restore License · Manage License · Redeem Code** (Dodo/customer portal links) |

**Do not clone blindly:** DevUtils uses emoji-heavy H2s (`🚀`, `🌐`). Keep emoji **sparingly** (1 per section max) or use Lucide icons for a slightly more "data platform" tone. Typography and spacing should feel native-macOS-clean, not SaaS-generic.

### 11.2 Visual design system

| Token | Value | Notes |
|---|---|---|
| **Font (UI)** | `Inter` or `SF Pro` system stack | Match DevUtils readability; `-apple-system` fallback |
| **Font (code / brew)** | `JetBrains Mono` or `SF Mono` | Tool names, `brew install`, demo code blocks |
| **Background** | `#FAFAFA` (light) / `#0A0A0A` (dark) | DevUtils-style soft off-white landing |
| **Surface / cards** | `#FFFFFF` / `#141414` with subtle border | `border-neutral-200/80`, `shadow-sm` |
| **Primary accent** | Teal or indigo (`#0D9488` or `#4F46E5`) | Distinct from DevUtils purple; pick one and stay consistent |
| **Text primary** | `#171717` / `#FAFAFA` | High contrast for long-scroll readability |
| **Text muted** | `#737373` | Subheads, captions |
| **Section max-width** | `max-w-6xl` (1152px) centered | DevUtils-style generous whitespace |
| **Section vertical rhythm** | `py-20 md:py-28` | Breathing room between feature blocks |
| **Border radius** | `rounded-xl` cards, `rounded-full` pills/badges | Soft, macOS-adjacent |
| **Primary CTA** | Large pill button, app icon left of label | "Download for macOS" — same hierarchy as DevUtils |
| **Secondary CTA** | Ghost/outline or text link | Pricing, Demo, View all tools |

**Components (shadcn/ui):** `Button`, `Badge`, `Card`, `Accordion` (What's in the box + FAQ), `Carousel` (testimonials), `Tabs` (demo tool switcher on `/demo`), `Dialog` (screenshot lightbox). Custom: `BrewInstallBlock`, `DownloadButton` (detects arch if possible), `VideoFeatureSection`, `ToolCategoryGrid`.

### 11.3 Landing page section order (wireframe)

Build `/` as a single scroll narrative. Each section gets an `id` for nav anchors.

```
┌─────────────────────────────────────────────────────────────┐
│ [Logo] DataEngUtils     Demo  Tools  FAQs  Changelog  Pricing  [Download] │
├─────────────────────────────────────────────────────────────┤
│  BADGE: Native on Apple Silicon · macOS 13+                 │
│  H1: All-in-one Toolbox for Data Engineers                  │
│  • 53+ carefully crafted data tools                         │
│  • Native macOS app — fast, offline, private                │
│  • Parquet, CSV, SQL, schemas — never upload to the cloud   │
│  ★★★★★ 4.9 · Based on user reviews (post-launch)           │
│  [Download for macOS]                                       │
│  brew install dataengutils                    [copy]        │
│  v1.0.0 · macOS 13+ · Intel & Apple Silicon               │
│                    [App screenshot / loop video]            │
├─────────────────────────────────────────────────────────────┤
│  TRUST: Trusted by data teams at … [logo strip]             │
│  [Testimonial carousel × 6]                                 │
├─────────────────────────────────────────────────────────────┤
│  #powerful-tools                                            │
│  [Video left]  53+ tools for pipelines, schemas, files…     │
├─────────────────────────────────────────────────────────────┤
│  #work-offline                                              │
│  Stop uploading production files to random websites…        │
│  [Video right]                                              │
├─────────────────────────────────────────────────────────────┤
│  #smart-clipboard                                           │
│  Examples: cron · JSON schema · postgres://… · base64…      │
│  [Screenshot: clipboard → tool auto-select]                 │
├─────────────────────────────────────────────────────────────┤
│  #file-tools  ⭐ differentiator                             │
│  CSV → Parquet · Parquet → CSV · Merge CSVs — multi-GB      │
│  [Video: drag file → convert → save]                        │
├─────────────────────────────────────────────────────────────┤
│  #converters · #inspectors · #generators  (3 blocks)        │
│  Alternating video/copy — category summaries                │
├─────────────────────────────────────────────────────────────┤
│  #details                                                   │
│  Native UI · Sidebar search · Syntax highlighting · Themes  │
├─────────────────────────────────────────────────────────────┤
│  #whats-in-the-box                                          │
│  Accordion: Format & Validate (11) · Converters (16) · …    │
│  [View all tools →]                                         │
├─────────────────────────────────────────────────────────────┤
│  #integrations (v1.1+)                                      │
│  Terminal · Raycast · Alfred — same DevUtils pattern        │
├─────────────────────────────────────────────────────────────┤
│  FINAL CTA: Use DataEngUtils today                          │
│  …never paste pipeline secrets into a browser tab again     │
│  [Download] · brew install · Also on Homebrew               │
├─────────────────────────────────────────────────────────────┤
│  #latest-release                                            │
│  v1.0.0 ✨ · bullet changelog · View all releases →         │
├─────────────────────────────────────────────────────────────┤
│  FOOTER: Product · License · Legal · Contact · Compare      │
└─────────────────────────────────────────────────────────────┘
```

### 11.4 Key page UX (non-landing)

| Page | DevUtils parallel | UX notes |
|---|---|---|
| `/pricing` | DevUtils pricing | 2 tiers: **Personal** (1 seat, perpetual) · **Team** (5 seats). Feature comparison table. Primary CTA → Dodo hosted checkout. FAQ accordion below fold. |
| `/demo` | DevUtils Demo | Grid of tools with **Try in browser** badges. JS-only tools fully interactive; Rust file tools show animated GIF + "Download for full version" overlay. |
| `/tools` | DevUtils screenshots index | Filterable grid by category; search box; each card → `/tools/[slug]`. |
| `/tools/[slug]` | Per-tool landing | H1 = tool name; live demo (if JS); 3-step "How it works"; related tools sidebar; sticky download CTA on scroll. |
| `/faqs` | DevUtils FAQs | Grouped: Purchase · License · Privacy · Tools · Refunds. Accordion + FAQ JSON-LD. |
| `/changelog` | DevUtils changelog | Version headers with emoji release notes; link from landing `#latest-release`. |
| `/success` | — | Show license key from Dodo `return_url`; copy button; activation steps; resend link. |

### 11.5 Media & motion

- **Hero:** 15–30s silent loop (WebM + MP4 fallback) showing sidebar search → open SQL Formatter → paste → format. Autoplay, muted, `prefers-reduced-motion` → static PNG.
- **Feature sections:** One short clip per major block (offline, smart clipboard, CSV→Parquet). Host on R2 (`ASSETS` bucket); lazy-load below fold.
- **Screenshots:** Retina `@2x` PNGs in `/public/screenshots/`; light + dark variants where the app supports both.
- **OG images:** Per-route dynamic OG via `@vercel/og` or static templates in R2 — tool pages get `{tool name} · DataEngUtils` card.

### 11.6 Accessibility & performance

- Semantic landmarks (`header`, `main`, `section`, `footer`); skip-to-content link.
- All videos have `aria-label`; carousel keyboard-navigable.
- Target **Lighthouse ≥ 90** on `/` and `/pricing`: lazy images, `next/image`, no render-blocking third-party except Plausible (defer).
- Dark mode: respect `prefers-color-scheme` on marketing site (optional v1.1; light-only is fine for launch if DevUtils-parity speed matters).

### 11.7 Implementation checklist (design)

- [ ] `website/components/marketing/` — `SiteHeader`, `HeroSection`, `BrewInstallBlock`, `VideoFeatureSection`, `TestimonialCarousel`, `ToolCategoryAccordion`, `DownloadCTA`, `LatestRelease`, `SiteFooter`
- [ ] Shared `content/tools/registry.ts` — single source for app sidebar + website tool grid + SEO slugs
- [ ] Figma or reference mood board pinned to DevUtils sections (internal only)
- [ ] Screenshot capture script from running Tauri app (`npm run capture-screenshots`)

---

## 12. Programmatic SEO

Goal: rank for **high-intent, tool-specific queries** (e.g. "parquet to csv converter mac", "sql formatter offline") and funnel traffic to **free in-browser demos** → **macOS download** → **purchase**.

### 12.1 URL taxonomy

| Pattern | Example | Purpose |
|---|---|---|
| `/tools/[slug]` | `/tools/parquet-to-csv` | Primary programmatic page (53 pages at launch) |
| `/tools` | index + category filters | Internal linking hub |
| `/blog/[slug]` | `/blog/why-not-upload-parquet-online` | Editorial / topical authority (manual) |
| `/compare/[competitor]` | `/compare/devutils` (optional, later) | Comparison intent |
| `/docs/[...slug]` | `/docs/tools/parquet-to-csv` | Support + long-tail "how to" |

**Slug rules:** kebab-case, match app tool folder slug (`src/tools/<slug>/`), never change post-launch (301 if renamed).

### 12.2 Single source of truth — tool SEO registry

```typescript
// website/content/tools/registry.ts (generated or hand-maintained, synced with app)
export interface ToolSeoEntry {
  slug: string;                    // parquet-to-csv
  name: string;                    // Parquet → CSV
  category: ToolCategory;            // converters | format-validate | inspectors | generators | encoders
  poweredBy: "js" | "rust" | "both";
  hasBrowserDemo: boolean;           // false for Rust file tools → show GIF + download CTA
  primaryKeyword: string;            // "parquet to csv converter mac"
  secondaryKeywords: string[];       // 3–5 long-tail variants
  metaTitle: string;                 // template-filled
  metaDescription: string;
  h1: string;
  intro: string;                     // 1 paragraph, unique
  steps: { title: string; body: string }[];  // How it works (3 steps)
  faqs: { question: string; answer: string }[];  // 3–5 per tool
  relatedSlugs: string[];            // 3–4 internal links
}
```

At build time: `generateStaticParams()` reads the registry → emits 53 static pages. Adding tool #54 = add one registry entry → page appears on next deploy.

### 12.3 Metadata templates

```typescript
// Default templates (override per tool in registry when needed)
metaTitle:       "{Tool Name} — Free Online + Offline Mac App | DataEngUtils"
metaDescription: "{Tool Name} for data engineers. {One-line benefit}. Try free in your browser or download the native macOS app — works offline, your data never leaves your machine."
h1:              "{Tool Name}"
canonical:       "https://dataengutils.com/tools/{slug}"
```

**Open Graph:** `og:type=website`, `og:image=/og/tools/{slug}.png` (1200×630), `twitter:card=summary_large_image`.

### 12.4 Structured data (JSON-LD per `/tools/[slug]`)

Emit **three** schemas per tool page:

1. **`SoftwareApplication`** — name, operatingSystem: macOS, applicationCategory: DeveloperApplication, offers (link to `/pricing`), aggregateRating (post-launch).
2. **`HowTo`** — 3 steps from registry (`steps` array).
3. **`FAQPage`** — from registry `faqs` array.

Landing `/` gets `SoftwareApplication` + `Organization`. `/faqs` gets site-wide `FAQPage`.

### 12.5 Keyword matrix (launch priority)

**Tier 1 — ship first (highest intent + differentiation):**

| Slug | Primary keyword |
|---|---|
| `parquet-to-csv` | parquet to csv converter mac |
| `csv-to-parquet` | csv to parquet converter free |
| `merge-csvs-to-parquet` | merge csv files into parquet |
| `parquet-inspector` | parquet file inspector tool |
| `sql-formatter` | sql formatter mac app offline |
| `json-to-create-table` | json to create table sql |
| `cron-expression-parser` | cron expression parser tool |
| `connection-string-parser` | connection string parser postgresql |
| `jwt-debugger` | jwt debugger tool mac |
| `dbt-yaml-validator` | dbt schema yml validator |

**Tier 2 — all remaining 43 tools** using category keyword patterns:

| Category | Title pattern | Example |
|---|---|---|
| Format & Validate | `{tool} online free` | json formatter validate online |
| Converters | `{input} to {output} converter` | json to yaml converter |
| Inspectors | `{thing} inspector / debugger` | regex tester online |
| Generators | `{thing} generator` | ulid generator bulk |
| Encoders | `{encoding} encode decode` | base64 encode decode file |

**Tier 3 — programmatic long-tail (post-launch):**

- `/tools/[slug]?q=` not used — instead add **`/guides/[slug]`** MDX pages: "How to convert CSV to Parquet on Mac without uploading to the cloud" (1 per Tier-1 tool).
- **Comparison snippets** in FAQ answers: "Unlike online converters, DataEngUtils processes files locally…"

### 12.6 Internal linking graph

```
/ (landing)
  → /tools (hub)
  → each /tools/[slug] (footer "Popular tools" links to Tier 1)
  → /pricing (sticky CTA on every tool page)

/tools/[slug]
  → 3–4 relatedSlugs (sidebar "Related tools")
  → /pricing
  → / (download CTA)
  → /docs/tools/[slug] (optional deep doc)

/blog/[slug]
  → 2–3 relevant /tools/[slug] links inline

/changelog
  → /tools/[slug] when release mentions a tool
```

Every tool page: **breadcrumb** `Home › Tools › {Category} › {Tool Name}` with `BreadcrumbList` JSON-LD.

### 12.7 Technical SEO checklist

- [ ] `app/sitemap.ts` — dynamic sitemap: `/`, `/pricing`, `/tools`, all `/tools/[slug]`, `/faqs`, `/changelog`, `/blog/*`, `/docs/*`
- [ ] `app/robots.ts` — allow all; `Sitemap: https://dataengutils.com/sitemap.xml`
- [ ] Canonical URLs on every page; no duplicate content between `/demo` and `/tools/[slug]` (demo redirects or canonical to tool page)
- [ ] `hreflang` not needed at launch (English only)
- [ ] Submit sitemap to **Google Search Console** + Bing Webmaster on deploy
- [ ] Core Web Vitals: LCP < 2.5s (hero image priority), CLS < 0.1
- [ ] Plausible custom events: `Download Click`, `Demo Used`, `Checkout Started` — correlate SEO landing pages via `document.referrer` or UTM-free path tracking

### 12.8 Content quality guardrails

Programmatic ≠ thin content. Each `/tools/[slug]` page must include:

1. **Unique intro** (≥ 80 words) — not template-only.
2. **Working demo OR honest "desktop only" block** with screenshot/GIF for Rust tools.
3. **3 How-it-works steps** specific to that tool.
4. **3–5 FAQs** answering real search queries (pulled from People Also Ask research).
5. **Related tools** — minimum 3 internal links.

**QA script:** CI check that every app tool in `src/tools/*/config.ts` has a matching `ToolSeoEntry` with non-empty `intro` and `faqs`.

---

## 13. Marketing Copy

**Brand voice:** Direct, engineer-to-engineer, privacy-first. Short sentences. No hype adjectives ("revolutionary", "AI-powered"). Mirror DevUtils' confidence: *you already do this manually — we made it native and offline.*

**Audience:** Data engineers, analytics engineers, platform engineers, and backend devs who touch pipelines, warehouses, and file formats daily.

### 13.1 Tagline & positioning

| Element | Copy |
|---|---|
| **Primary tagline** | All-in-one Toolbox for Data Engineers |
| **Sub-tagline (hero)** | 53+ carefully crafted tools for schemas, SQL, files, and pipelines — native macOS, fully offline. |
| **One-liner (meta / PH)** | The offline macOS toolbox for Parquet, CSV, SQL, and schema work — stop uploading production data to random websites. |
| **Privacy promise** | Everything you paste or drop into the app never leaves your machine. |
| **Differentiator line** | The only offline Mac app with native Parquet & CSV file tools built for multi-GB datasets. |

### 13.2 Hero block (landing `/`)

```
[Badge]  Native on Apple Silicon · macOS 13+

[H1]     All-in-one Toolbox
         for Data Engineers

[Bullets]
  • 53+ carefully crafted data tools
  • Native macOS app — fast, beautiful, fully offline
  • Parquet, CSV, SQL & schemas — your data never leaves your Mac

[Rating] ★★★★★ 4.9 · Based on user reviews        (enable post-launch)

[CTA]    Download for macOS

[Terminal]
  brew install dataengutils                         [Copy]

[Meta]   v{version} · macOS 13+ · Intel & Apple Silicon
```

### 13.3 Feature section copy (DevUtils section parity)

| Section ID | Headline | Body copy |
|---|---|---|
| `#powerful-tools` | **53+ tools built for data work** | Format SQL, validate dbt YAML, convert JSON to DDL, inspect Parquet row groups, parse cron schedules, debug JWTs, generate test data — all in one searchable sidebar. Fully customizable layout. |
| `#work-offline` | **Work offline. Keep your data private.** | Stop uploading production CSVs, Parquet files, and connection strings to random websites full of ads and trackers. DataEngUtils runs entirely on your Mac. No cloud. No account required to use tools. |
| `#smart-clipboard` | **Smart clipboard detection** | Paste from your pipeline logs and DataEngUtils opens the right tool automatically. |
| *(examples)* | | `0 9 * * 1-5` → Cron Expression Parser · `{"id": 1, ...}` → JSON Formatter · `postgres://user:pass@host:5432/db` → Connection String Parser · `PAR1…` / base64 blob → Parquet Inspector |
| `#file-tools` | **Native file tools for Parquet & CSV** | Convert, merge, and inspect multi-gigabyte files without loading them into memory. CSV → Parquet, Parquet → CSV, and Merge CSVs → Parquet — powered by Polars in Rust, not a browser tab. |
| `#converters` | **Converters & parsers** | JSON ↔ YAML, JSON → CREATE TABLE (Postgres, BigQuery, Snowflake), Unix timestamps, Avro schemas, number bases, and more. |
| `#inspectors` | **Inspectors & debuggers** | Parquet Inspector, JWT Debugger, Regex Tester, Connection String Parser, SQL Query Explainer, Text Diff — fast UI, instant results. |
| `#generators` | **Generators** | UUIDs, ULIDs, Snowflake IDs, faker-based test data, mock SQL INSERTs, hashes — bulk generation when you need volume. |
| `#details` | **The little details** | Handcrafted native UI · Sidebar search · Code syntax highlighting · Light & dark theme · Organize tools into groups |
| `#whats-in-the-box` | **What's in the box?** | 53+ data engineering tools you'll use every week. [View all tools →] |
| `#integrations` | **Integrations** *(v1.1)* | Launch tools from Terminal, Raycast, or Alfred without leaving your flow. |
| `#final-cta` | **Use DataEngUtils today** | …and never paste pipeline secrets into a browser tab again. |

### 13.4 Social proof placeholders

**Trust strip (pre-logo):** "Trusted by data engineers at startups and enterprises" — replace with real logos as approvals arrive.

**Testimonial template (collect during beta):**
> "I was pasting `{specific pain}` into `{sketchy website}` several times a day. DataEngUtils is **constantly open** next to my IDE — `{specific tool}` alone paid for the license."
> — **{Name}**, {Title} – {Company}

**Launch channels copy (short):**
- **Product Hunt:** "Offline macOS toolbox for data engineers — Parquet, CSV, SQL, schemas. 53 tools, zero cloud uploads."
- **Hacker News:** "Show HN: DataEngUtils – native Mac app for Parquet/CSV/SQL offline (Tauri + Polars)"
- **dbt Slack / data eng communities:** Lead with **dbt YAML Validator** + **JSON → CREATE TABLE** — concrete daily pain.

### 13.5 Pricing page copy

```
[H1]  Simple pricing. Buy once, use forever.

[Sub] Personal license for solo engineers. Team license for squads.
      All prices include VAT where applicable — handled by our payment provider.

┌─────────────────────┐  ┌─────────────────────┐
│ Personal            │  │ Team                │
│ $XX one-time        │  │ $XXX one-time       │
│ 1 Mac · 1 seat      │  │ 5 seats             │
│ All 53 tools        │  │ All 53 tools        │
│ Free updates (1 yr) │  │ Free updates (1 yr) │
│ Offline forever     │  │ Priority support    │
│ [Buy Personal]      │  │ [Buy Team]          │
└─────────────────────┘  └─────────────────────┘

[Footnote] 30-day refund policy · License key by email · Works fully offline after activation
```

FAQ bullets for pricing: upgrade Personal → Team, refund policy, student/indie discount (optional later), "Does it work on Apple Silicon?", "Do I need an internet connection?"

### 13.6 Tool page copy template (`/tools/[slug]`)

```markdown
# {Tool Name}

{Unique intro paragraph — what it does, who uses it, why offline matters for this tool.}

## Try it free
{Live demo component OR "Available in the desktop app" + GIF}

## How it works
1. **{Step 1}** — {body}
2. **{Step 2}** — {body}
3. **{Step 3}** — {body}

## Why not use an online tool?
Online {tool category} tools require uploading your data to a third-party server.
For {specific data type}, that is a security and compliance risk.
DataEngUtils runs locally — same convenience, none of the exposure.

## Frequently asked questions
{3–5 FAQs from registry}

## Get the full experience
Download DataEngUtils for macOS — all 53 tools, offline, one searchable sidebar.
[Download for macOS]  [View pricing]
```

**Example — `parquet-to-csv` intro:**
> Convert Parquet files to CSV on your Mac without uploading them to a cloud converter. DataEngUtils streams large files through Polars locally — select columns, handle nested types with clear errors, and save wherever you want. Built for data engineers who cannot send production datasets to a browser tab.

### 13.7 FAQ page (site-wide) — seed questions

**Purchase & license**
- How do I activate my license? → Settings → License, paste key from email.
- Can I use my license offline? → Yes, after first activation.
- What is your refund policy? → 30 days via Dodo/support.
- Personal vs Team license? → Seat count; Team = 5 activations.

**Privacy & security**
- Does DataEngUtils send my data anywhere? → No. Tools run locally. Weekly license ping sends only license hash + machine ID.
- Is my Parquet/CSV data uploaded during conversion? → Never.

**Product**
- Apple Silicon support? → Yes, universal binary.
- How is this different from DevUtils? → DevUtils targets general developers; we focus on data engineering (Parquet, dbt, warehouses, pipelines). Complementary, not identical.
- Will there be a Windows version? → Roadmap item (M13); macOS first.

### 13.8 Email & post-purchase copy

**Dodo activation instructions (entitlement field):**
> Open DataEngUtils → Settings (⌘,) → License → paste your key → Activate.
> Your license works offline. Keep this email for your records.

**`/success` page:**
> Payment successful! Your license key is below and was sent to **{email}**.
> `[LICENSE-KEY]` [Copy]
> Next: Download the app if you have not already → [Download for macOS]

**Resend license page:**
> Enter the email you used at checkout. We will resend your license key.
> (Turnstile protected · max 3 requests per hour)

### 13.9 Copy localization note

Launch **English only**. Registry fields (`intro`, `faqs`, `metaDescription`) structured for future i18n (`intro_en`, etc.) but do not build i18n routes until post-PMF.

---

## 14. Security

- **Webhook signature verification** + replay protection (timestamp window) + idempotency table.
- **Secrets only in Worker env**; the Ed25519 **public** key is the only license material embedded in the app.
- **Public Dodo license endpoints** are safe to call from the app (no API key); server-only Dodo API key never reaches the client.
- **Rate limiting** on `/api/license/verify`, `/resend` via KV counters; **Turnstile** on public forms.
- **Security headers** via `next.config` / Pages `_headers`: CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
- **R2 access** via short-lived signed URLs or Worker-proxied reads — bucket is not public.
- **PII minimization:** store email + Dodo IDs only; Dodo (MoR) holds payment data — we never touch card data (PCI scope = Dodo).

---

## 15. Deployment

1. `npm create cloudflare@latest website -- --framework=next` (OpenNext Cloudflare adapter) or add `@opennextjs/cloudflare` to an existing Next.js app.
2. Create resources:
   - `wrangler d1 create dataengutils` → run `wrangler d1 migrations apply dataengutils`.
   - `wrangler r2 bucket create dataengutils-releases` and `...-assets`.
   - `wrangler kv namespace create CACHE`.
3. Add bindings to `wrangler.jsonc`; set secrets via `wrangler secret put` (or Pages → Settings → Variables).
4. Connect repo to **Cloudflare Pages**; build command `npx opennextjs-cloudflare build`, deploy via `wrangler deploy` / Pages CI.
5. Add custom domain `dataengutils.com` + DNS (Cloudflare-managed). Enable HTTPS/HSTS.
6. Upload signed release artifacts to R2 (`RELEASES` bucket) as part of the desktop M8 release CI; insert `downloads` row.

---

## 16. Dodo Setup (dashboard, mostly no-code)

1. Create account → verify business (Dodo onboarding is fast per their case studies).
2. Create **Products**: "DataEngUtils — Personal" (one-time) and "DataEngUtils — Team (5 seats)".
3. Create a **License Key entitlement**: activation limit `1` (personal) / `5` (team), duration = perpetual (one-time), activation instructions: *"Open DataEngUtils → Settings → License and paste your key."* Attach to both products.
4. Configure **return URL** → `https://dataengutils.com/success`.
5. Add a **webhook endpoint** → `https://dataengutils.com/api/dodo/webhook`; copy the signing secret into `DODO_WEBHOOK_SECRET`.
6. Get a **payment link / hosted checkout URL** → `NEXT_PUBLIC_DODO_CHECKOUT_URL` for the pricing page (no-code checkout).
7. Test in Dodo **test mode** (`test.dodopayments.com`) before going live.

---

## 17. Milestone — M9 Website, Payments & License Server

**Parent milestone in `plan.md`:** M9  
**Goal:** Full paying-customer flow on `dataengutils.com`: **discover → pay → receive key → activate offline → revocation works**, with a DevUtils-quality marketing site and programmatic SEO for all 53 tools.

**Duration:** 9–10 days (solo)  
**Dependencies:** M2 (Ed25519 license key format + weekly ping stub), M8 (signed `.dmg` artifact for R2)  
**Reference sections:** architecture §5–§9, design §11, SEO §12, copy §13, security §14

**Execution order:** M9a → M9b can overlap with M9c once scaffold exists. **M9d must complete before M9e.** M9f and M9g can run in parallel after M9b. **Do not call M9 done until every exit criterion in §17.8 passes.**

```
M9a Scaffold ──▶ M9b Landing ──▶ M9f SEO ──┐
       │              │                     ├──▶ M9g Launch readiness ──▶ M9 DONE
       └──▶ M9c Pages ──────────────────────┘
M9a ──▶ M9d License API ──▶ M9e Commerce
M9a ──▶ M9g Downloads (R2) ────────────────┘
```

---

### M9a — Cloudflare + Next.js Scaffold & Design System
**Duration:** 1.5 days  
**Goal:** Empty site deploys to Cloudflare Pages with bindings wired; design tokens and shared layout ready for all pages.

**Scope:**
- Create `website/` per §6: Next.js 14 App Router + `@opennextjs/cloudflare`.
- `wrangler.jsonc`: D1, R2 (`RELEASES`, `ASSETS`), KV (`CACHE`) bindings (§7).
- Run D1 migration `0001_init.sql` (§8) on local + production.
- Tailwind + shadcn/ui + Lucide; design tokens from §11.2 (`globals.css`).
- Shared layout: `SiteHeader` (sticky nav: Demo · Tools · FAQs · Changelog · Pricing · Download), `SiteFooter`, skip-to-content link.
- Placeholder routes for all pages in §10 (empty shells OK).
- CI: `npx opennextjs-cloudflare build` passes; deploy preview on Cloudflare Pages.

**Exit criteria:**
- [ ] `website/` builds locally and on Cloudflare Pages preview without errors.
- [ ] D1, R2, KV bindings resolve in a smoke-test API route (`GET /api/health` → `{ ok: true }`).
- [ ] D1 schema applied; `customers`, `licenses`, `webhook_events`, `downloads` tables exist.
- [ ] `SiteHeader` + `SiteFooter` render on every marketing route; nav anchor links wired (can scroll to empty sections).
- [ ] Design tokens documented in code (font, accent color, section spacing) match §11.2.

---

### M9b — DevUtils-Style Landing Page
**Duration:** 2 days  
**Goal:** `/` is a conversion-ready long-scroll page matching DevUtils IA (§11.3) with final marketing copy (§13).

**Scope:**
- All landing sections in wireframe order: hero, trust strip, testimonial carousel (placeholder OK), `#powerful-tools`, `#work-offline`, `#smart-clipboard`, `#file-tools`, `#converters`, `#inspectors`, `#generators`, `#details`, `#whats-in-the-box`, `#final-cta`, `#latest-release`.
- Components: `HeroSection`, `BrewInstallBlock` (`brew install dataengutils` + copy), `DownloadButton`, `VideoFeatureSection`, `TestimonialCarousel`, `ToolCategoryAccordion` (5 categories, counts from tool registry stub).
- Copy from §13.1–§13.3 and §13.4 (placeholders where noted).
- Hero screenshot or static PNG; `prefers-reduced-motion` respected (§11.5–§11.6).
- JSON-LD on `/`: `Organization` + `SoftwareApplication`.

**Exit criteria:**
- [ ] Landing page section order matches §11.3 wireframe (all `id` anchors work from header nav).
- [ ] Hero shows badge, H1, 3 bullets, Download CTA, brew block, version/platform line per §13.2.
- [ ] All feature blocks use copy from §13.3 (not lorem ipsum).
- [ ] `#whats-in-the-box` accordion lists 5 categories with correct tool counts (11 / 16 / 12 / 9 / 5 = 53).
- [ ] Lighthouse ≥ 90 on `/` for Performance, Accessibility, Best Practices, SEO.
- [ ] Keyboard-navigable testimonial carousel; semantic landmarks present.

---

### M9c — Supporting Marketing Pages
**Duration:** 1.5 days  
**Goal:** Pricing, FAQ, changelog, and demo hub live with final copy and DevUtils-parity UX (§11.4).

**Scope:**
- `/pricing` — Personal + Team tiers, feature table, Dodo checkout CTAs (links OK before M9e), pricing FAQ accordion (§13.5).
- `/faqs` — grouped accordions: Purchase · License · Privacy · Tools · Refunds (§13.7); `FAQPage` JSON-LD.
- `/changelog` — MDX or content-driven; latest release also feeds landing `#latest-release`.
- `/demo` — grid of tools; "Try in browser" badge for JS tools; GIF + download overlay stub for Rust tools.
- `/resend` — form shell (Turnstile widget mounted; handler wired in M9e).

**Exit criteria:**
- [ ] `/pricing`, `/faqs`, `/changelog`, `/demo` render and are linked from header + footer.
- [ ] Pricing page copy matches §13.5; both tier CTAs point to Dodo checkout URLs (test mode OK).
- [ ] FAQ page has ≥ 10 seed Q&As from §13.7 with valid `FAQPage` JSON-LD.
- [ ] Changelog shows at least v1.0.0 entry; landing `#latest-release` reflects it.
- [ ] `/demo` lists all tools from registry with correct `hasBrowserDemo` badge.
- [ ] Lighthouse ≥ 90 on `/pricing`.

---

### M9d — License API & Dodo Webhook (Option A)
**Duration:** 2 days  
**Goal:** Backend records purchases, mints offline JWTs, and serves `/api/license/verify` for the desktop app's M2 weekly ping.

**Scope:**
- `POST /api/dodo/webhook` — Standard-Webhooks verify, idempotency via `webhook_events`, handlers for `payment.succeeded`, `entitlement_grant.delivered`, `refund.succeeded`, `entitlement_grant.revoked`, `subscription.on_hold` (§9).
- **Option A:** on `payment.succeeded` → upsert `customers` + `licenses`, mint Ed25519 JWT (`LICENSE_SIGNING_KEY`), store in `app_jwt`.
- `POST /api/license/verify` — `{ machineId, licenseKey | jwt }` → `{ valid, status, reason, seatsRemaining }`; KV cache TTL ~6h; rate-limit by IP (§9).
- Dodo dashboard setup per §16 (test mode): products, License Key entitlement, webhook URL, signing secret in Worker env.
- Secrets never committed; documented in runbook only.

**Exit criteria:**
- [ ] Dodo test webhook delivers to `/api/dodo/webhook`; invalid signature returns `401`; duplicate `webhook-id` returns `200` without double-processing.
- [ ] Test `payment.succeeded` creates `customers` + `licenses` row with non-empty `app_jwt`.
- [ ] Minted JWT verifies offline in desktop app (M2) with embedded public key.
- [ ] Test `refund.succeeded` sets `status='revoked'` and purges KV cache; `/api/license/verify` returns `valid: false` within one request.
- [ ] `/api/license/verify` returns `valid: true` for active license; rate-limit blocks after threshold (manual test).
- [ ] All webhook events logged in `webhook_events` with `processed` / `failed` status.

---

### M9e — Commerce Flow (Dodo Checkout + Success + Resend)
**Duration:** 1 day  
**Goal:** Customer can pay in Dodo test mode, see key on `/success`, receive email, and resend if needed.

**Scope:**
- Dodo hosted checkout URLs on `/pricing` (Personal + Team); optional `/checkout` redirect wrapper.
- `/success` — parse Dodo `return_url` params (`license_key`, `email`, `payment_id` / `subscription_id`); copy button; activation steps (§13.8).
- `POST /api/license/resend` — Turnstile verify → D1 email lookup → Resend email with key; KV rate-limit 3/hour/email (§9).
- Resend email template per §13.8; Dodo entitlement activation instructions configured (§16 step 3).
- Wire Plausible event: `Checkout Started`, `Purchase Success` (custom props).

**Exit criteria:**
- [ ] End-to-end test purchase in Dodo **test mode**: checkout → `/success` shows key + email → key arrives by email (Dodo and/or Resend).
- [ ] License key on `/success` is copyable; page shows activation steps from §13.8.
- [ ] `/resend` with valid email resends key; Turnstile blocks bots; 4th request within 1 hour returns rate-limit error.
- [ ] Refund in Dodo test mode revokes key; app weekly ping (or manual `/api/license/verify`) confirms revocation within 7-day grace logic.

---

### M9f — Programmatic SEO (53 Tool Pages)
**Duration:** 2 days  
**Goal:** Every app tool has a unique, indexable `/tools/[slug]` page that ranks for target keywords and converts to download.

**Scope:**
- `website/content/tools/registry.ts` — `ToolSeoEntry` per §12.2; slugs match `src/tools/<slug>/`.
- `generateStaticParams()` → 53 SSG pages at `/tools/[slug]`.
- Per page: unique intro (≥ 80 words), 3 How-it-works steps, 3–5 FAQs, related tools sidebar, breadcrumb, sticky download CTA (§12.6–§12.8).
- Tier 1 tools (§12.5) get hand-written copy first; Tier 2 uses templates with unique intros/FAQs.
- JS tools: embed in-browser demo; Rust file tools: GIF/screenshot + honest "desktop only" block.
- `/tools` index — category filter + search.
- `app/sitemap.ts`, `app/robots.ts`; per-page metadata + OG image; JSON-LD: `SoftwareApplication`, `HowTo`, `FAQPage`, `BreadcrumbList` (§12.3–§12.4).
- CI QA script: every `src/tools/*/config.ts` slug has registry entry with non-empty `intro` and `faqs`.

**Exit criteria:**
- [ ] 53 `/tools/[slug]` pages build statically; zero slug mismatches vs app tool folders.
- [ ] All Tier 1 tools (§12.5 table) have hand-reviewed copy, not generic template-only text.
- [ ] Every page passes content guardrails (§12.8): intro ≥ 80 words, 3 steps, 3+ FAQs, 3+ internal links.
- [ ] JS demo tools render working in-browser demo; Rust tools show GIF/screenshot + download CTA (no broken demo iframe).
- [ ] `sitemap.xml` lists `/`, `/pricing`, `/tools`, all 53 slugs, `/faqs`, `/changelog`; submitted to Google Search Console.
- [ ] CI registry check passes on every PR touching tools.

---

### M9g — Downloads, Updater, Security & Launch Readiness
**Duration:** 1 day  
**Goal:** App binaries served from R2; updater manifest live; security headers and analytics complete; domain production-ready.

**Scope:**
- Upload signed `.dmg` (M8 artifact) to R2 `RELEASES`; insert `downloads` row.
- `GET /api/download/[platform]` — signed redirect to R2 object (§9).
- `GET /api/releases/latest` — Tauri updater manifest from R2 + `downloads` (§9); desktop app updater endpoint configured.
- Security headers: CSP, HSTS, X-Frame-Options, Referrer-Policy (§14); R2 buckets not public.
- Plausible on all pages; custom events: `Download Click`, `Demo Used` (§12.7).
- Custom domain `dataengutils.com` on Cloudflare Pages; HTTPS enforced.
- OG images for `/` and Tier 1 tool pages (static or generated).

**Exit criteria:**
- [ ] `GET /api/download/macos-aarch64` (and x86_64 if shipped) returns valid signed URL; file SHA256 matches `downloads` row.
- [ ] `/api/releases/latest` returns manifest consumed successfully by Tauri updater (manual test against M8 app).
- [ ] securityheaders.com grade ≥ A on `/` and `/pricing`; no secrets in client bundle or git history.
- [ ] Plausible receives pageviews and custom events in dashboard.
- [ ] `dataengutils.com` resolves with valid TLS; www redirect configured if applicable.

---

### 17.8 M9 Overall Exit Criteria (definition of done)

M9 is **complete** only when **all** boxes below are checked. These supersede individual sub-milestone checks for launch sign-off.

#### Commerce & licensing
- [ ] Dodo **test-mode** purchase → email + `/success` → paste key in app → **full offline activation** (Option A JWT).
- [ ] Simulated refund revokes license; app invalidates within M2's 7-day grace window via `/api/license/verify`.
- [ ] Personal (1 seat) and Team (5 seats) products both purchasable in test mode with correct seat count in JWT.

#### Backend & infrastructure
- [ ] Webhook signature verification + idempotency proven with replay test.
- [ ] D1 holds accurate customer/license records for every test transaction.
- [ ] KV cache and rate limits verified on `/api/license/verify` and `/api/license/resend`.
- [ ] Downloads and updater manifest served from R2 with no public bucket exposure.

#### Marketing site & design
- [ ] Landing page matches DevUtils-style structure (§11.3): hero → trust → features → what's-in-the-box → final CTA → latest release.
- [ ] All §10 routes live except optional `/blog` and `/docs` (may ship empty with "coming soon" — not blocking if linked as disabled).
- [ ] Marketing copy on `/`, `/pricing`, `/faqs` reviewed against §13; no placeholder lorem ipsum on customer-facing pages.

#### SEO & discoverability
- [ ] 53 programmatic `/tools/[slug]` pages indexed-ready (sitemap submitted to Google Search Console).
- [ ] Tier 1 keyword pages (§12.5) have unique intros, FAQs, and JSON-LD validated (Google Rich Results Test).
- [ ] Lighthouse ≥ 90 on `/` and `/pricing`; LCP < 2.5s on landing hero.

#### Security & compliance
- [ ] All secrets in Worker env only; webhook rejects unsigned payloads.
- [ ] Turnstile active on `/resend`; PCI scope remains with Dodo (no card data touches our servers).
- [ ] Privacy FAQ accurately describes weekly license ping (§13.7).

#### Tier 1 fast path (optional early revenue checkpoint)
- [ ] **Before M9d completes:** pricing page can link to Dodo no-code checkout + Dodo-native license email as interim path (§3 Tier 1). Not a substitute for M9 done, but unblocks selling during build.

---

### 17.9 Duration summary

| Sub-milestone | Focus | Est. |
|---|---|---|
| M9a | Scaffold + design system + Cloudflare bindings | 1.5 d |
| M9b | DevUtils landing page | 2 d |
| M9c | Pricing, FAQ, changelog, demo | 1.5 d |
| M9d | Webhook + license verify (Option A) | 2 d |
| M9e | Checkout + success + resend | 1 d |
| M9f | 53 programmatic SEO tool pages | 2 d |
| M9g | R2 downloads, updater, security, domain | 1 d |
| **Total** | | **~11 d** (some parallelization → **9–10 d** calendar) |

**Parallelization tips:**
- Start **M9f registry** (slug list + Tier 1 copy) while **M9b** landing is in progress — copywriting does not block UI.
- **M9g** R2 upload can happen as soon as M8 artifact exists, parallel to **M9d**.
- **M9c** pages can build on M9a scaffold while **M9b** landing sections are polished.

---

## 18. Pre-Launch Checklist (website-specific)

Quick reference before calling M9 done or starting M10:

- [ ] Dodo account verified; products live (or test mode signed off for launch)
- [ ] Cloudflare D1 / R2 / KV / Pages production bindings confirmed
- [ ] All Worker secrets set (`DODO_*`, `LICENSE_SIGNING_KEY`, `RESEND_API_KEY`, `TURNSTILE_SECRET`)
- [ ] `dataengutils.com` DNS + TLS live
- [ ] Google Search Console property verified; sitemap submitted
- [ ] Plausible dashboard receiving events
- [ ] At least 3 beta testimonials OR hide carousel until real quotes exist
- [ ] Screenshots/GIFs captured from real Tauri app (not mockups)
- [ ] Runbook: how to upload new release to R2 + update `downloads` row + changelog

---

## 19. Cost Snapshot

| Item | Cost |
|---|---|
| Cloudflare Pages + Workers + D1 + KV | Free tier covers launch; Workers Paid $5/mo if needed |
| Cloudflare R2 | ~$0.015/GB-mo storage, **$0 egress** |
| Dodo Payments | MoR fee per transaction (no monthly platform fee); they remit tax |
| Resend | Free tier (3k emails/mo) then ~$20/mo |
| Plausible | ~$9/mo (or self-host) |
| Domain | ~$10–15/yr |

---

## References

- DevUtils (design reference) — [devutils.com](https://devutils.com/)
- Dodo Payments — [dodopayments.com](https://dodopayments.com/)
- Dodo License Keys — [docs.dodopayments.com/features/license-keys](https://docs.dodopayments.com/features/license-keys)
- Dodo Webhooks — [docs.dodopayments.com/developer-resources/webhooks](https://docs.dodopayments.com/developer-resources/webhooks)
- OpenNext Cloudflare adapter — [opennext.js.org/cloudflare](https://opennext.js.org/cloudflare)
- Cloudflare D1 / R2 / KV — [developers.cloudflare.com](https://developers.cloudflare.com/)
