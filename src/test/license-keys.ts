import { SignJWT, importJWK, type JWK } from "jose";

/**
 * Test-only Ed25519 keypair. Deliberately NOT the production key in
 * `src/lib/license/constants.ts` — a committed private key must never be able
 * to sign licences that a real build accepts. Unit and e2e tests inject
 * `TEST_PUBLIC_JWK` where a key needs to verify.
 */
export const TEST_PRIVATE_JWK: JWK = {
  crv: "Ed25519",
  x: "SKZx8enh1-1xPqbs5dAplr7uO88kmDhXSWfwHIIWJxA",
  d: "hMaBMur2Ol3c4CxUUg143FQGL7Mw13MWUlvaNbeGE70",
  kty: "OKP",
  alg: "EdDSA",
};

export const TEST_PUBLIC_JWK: JWK = {
  crv: "Ed25519",
  x: "SKZx8enh1-1xPqbs5dAplr7uO88kmDhXSWfwHIIWJxA",
  kty: "OKP",
  alg: "EdDSA",
};

interface CreateTestLicenseKeyOptions {
  email?: string;
  type?: "personal" | "team";
  issuedAt?: number;
}

export async function createTestLicenseKey(
  options: CreateTestLicenseKeyOptions = {},
): Promise<string> {
  const email = options.email ?? "qa@dataengutils.com";
  const type = options.type ?? "personal";
  const issuedAt = options.issuedAt ?? Math.floor(Date.now() / 1000);

  const privateKey = await importJWK(TEST_PRIVATE_JWK, "EdDSA");

  return new SignJWT({ email, type, issued_at: issuedAt })
    .setProtectedHeader({ alg: "EdDSA" })
    .setIssuedAt(issuedAt)
    .sign(privateKey);
}
