# Licence key contract

Keys are **Ed25519 JWTs** signed by the marketing site (`dataengutils_landing/website`).
The app verifies them **fully offline** against a hard-coded public key. The private
key is **never** in this repo — it lives only in the website's Cloudflare secret
`LICENSE_SIGNING_KEY`.

## What the app must accept (in `src/lib/license.ts`)

- Header: `alg: "EdDSA"` — the only algorithm allowed.
- Claims:
  - `email` — string
  - `type` — `"personal" | "team"`
  - `issued_at` — unix **seconds** (number)
  - extras (`iss`, `aud`, `sub`, `iat`, `seats`) may be present → **ignore them**
- **No `exp`.** Licences are perpetual; do not require or add an expiry.

## Production public key (currently in `src/lib/license/constants.ts`)

```ts
{ crv: "Ed25519", x: "i0how_gM_4wyniyWFvF5xU2yBnFGcxcLW8FdbN068-s", kty: "OKP", alg: "EdDSA" }
```

Public → safe to share. The private half is the website secret only.

## Verification on every launch

The app ignores the stored `licensed` boolean and re-verifies the stored key on
every read. A tampered key, a rotated key, or a locally blacklisted revoked key
falls back to Demo while keeping the copy count. This is what makes the store
untrusted input, not a trusted cache.

## Revocation (refund/cancel)

The landing site owns refunds, so the app performs one **best-effort** check:

```
POST https://dataengutils.com/api/license/verify
Content-Type: application/json
{ "hash": "<sha256 hex of the normalized key>" }
```

- Send **only the hash** — never the key or the email. The landing can compute
  the same hash at issuance and on refund.
- `200 {"revoked": false}` → keep the licence and cache the check for 24 h.
- `200 {"revoked": true}` or `403` → clear the key, add the hash to
  `revokedHashes`, and fall back to Demo. Re-pasting the same key is rejected.
- Any other status, timeout (5 s), or network failure → **fail open**; never lock
  a paying customer out because the endpoint is down.
- At most one check per 24 h, and never while `navigator.onLine === false`.

The landing must allow CORS from `https://app.dataengutils.com` for
`POST, OPTIONS` with `content-type`, rate-limit the endpoint, and must not log
the hash as a credential (it is only an identifier).

The app CSP allows exactly this origin:
`connect-src 'self' https://dataengutils.com` (`public/_headers`).

## Rules

1. **One hard-coded production key. No env/build override** — a test build must
   never be able to accept forgeable keys in production.
2. Keep the committed test keypair in `src/test/license-keys.ts` **separate** from
   production. Tests inject it: `verifyLicenseKey(key, TEST_PUBLIC_JWK)` /
   `activateLicense(key, TEST_PUBLIC_JWK)`. The production key is only ever the
   *default argument* (used by the real UI). `src/lib/license.test.ts` fails if
   the two keys ever match.
3. If a test needs a valid key, it must not depend on the production key.
4. No other network calls. The revocation check above is the only exception; the
   e2e suite fails on any other cross-origin request.

## E2E exception (test browser only)

The e2e suite must exercise the real signed-key path, but the production bundle
contains only the production key. `e2e/test-fixtures.ts` therefore rewrites the
served JS to substitute `TEST_PUBLIC_JWK` **inside the test browser**, and seeds a
test-signed JWT. `dist/` never contains the test key, and there is no runtime
flag or env override in the app.

## Rotation (do website + app together)

```bash
# 1. in the WEBSITE repo — prints the new secret + public JWK
npm run check:license -- --generate

# 2. set the secret (website)
wrangler secret put LICENSE_SIGNING_KEY          # + update website/.dev.vars

# 3. in THIS repo — paste the new public JWK into src/lib/license/constants.ts
npm run license:key                              # optional local fixture
```

Previously issued keys stop verifying after a rotation — fine pre-launch, but
rotate as one step. Treat any key that ever appeared in git history as burned:
generate a new pair, update the secret, and reissue.

## Verify

The website side signs a sample licence and asserts the contract end to end:
`npm run check:license` (website repo).
