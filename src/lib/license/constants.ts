// Production public key. The matching private key lives only in the website's
// LICENSE_SIGNING_KEY secret (dataengutils_landing/website) — never in this repo.
// Rotate with: `npm run check:license -- --generate` in the website repo.
// Tests use a separate, committed test key (see src/test/license-keys.ts).
export const LICENSE_PUBLIC_JWK = {
  crv: "Ed25519",
  x: "i0how_gM_4wyniyWFvF5xU2yBnFGcxcLW8FdbN068-s",
  kty: "OKP",
  alg: "EdDSA",
} as const;

export const WATERMARK_SUFFIX =
  "\n\n-- Generated with DataEngUtils (dataengutils.com) --";

export const WATERMARK_THRESHOLD = 30;
export const NUDGE_START = 10;
export const NUDGE_INTERVAL = 10;

// Refund/cancel revocation. The endpoint lives on the landing site, so the app
// CSP must allow exactly this origin (see public/_headers).
export const REVOCATION_ENDPOINT = "https://dataengutils.com/api/license/verify";
export const REVOCATION_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const REVOCATION_TIMEOUT_MS = 5000;

export const PRICING_URL = "https://dataengutils.com/pricing";
