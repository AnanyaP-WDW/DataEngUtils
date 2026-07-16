import { SignJWT, importJWK, type JWK } from "jose";

export const TEST_PRIVATE_JWK: JWK = {
  crv: "Ed25519",
  x: "mKw15q9crLC-8qAXchh9Dn1EQt73y2BOm6arTaKzC0w",
  d: "v-UlzmucBb3DD0lkCukS2ID-qNmc5-K7EmOyCyA5R_4",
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
