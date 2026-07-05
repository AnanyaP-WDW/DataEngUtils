export const LICENSE_PUBLIC_JWK = {
  crv: "Ed25519",
  x: "mKw15q9crLC-8qAXchh9Dn1EQt73y2BOm6arTaKzC0w",
  kty: "OKP",
  alg: "EdDSA",
} as const;

export const WATERMARK_SUFFIX =
  "\n\n-- Generated with DataEngUtils (dataengutils.com) --";

export const WATERMARK_THRESHOLD = 30;
export const NUDGE_START = 10;
export const NUDGE_INTERVAL = 10;

export const REVOCATION_CHECK_ENABLED = false;
export const REVOCATION_ENDPOINT = "https://dataengutils.com/api/license/verify";

export const PRICING_URL = "https://dataengutils.com/pricing";
