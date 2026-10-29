import { describe, expect, it } from "vitest";
import {
  applyWatermark,
  shouldShowNudge,
  verifyLicenseKey,
} from "../lib/license";
import { createTestLicenseKey, TEST_PUBLIC_JWK } from "../test/license-keys";
import { LICENSE_PUBLIC_JWK } from "./license/constants";

describe("license", () => {
  it("never uses the committed test key as the production trust anchor", () => {
    expect(LICENSE_PUBLIC_JWK.x).not.toBe(TEST_PUBLIC_JWK.x);
    expect("d" in LICENSE_PUBLIC_JWK).toBe(false);
  });

  it("applies watermark after threshold for unlicensed users", () => {
    expect(applyWatermark("output", 29, false)).toBe("output");
    expect(applyWatermark("output", 30, false)).toContain("DataEngUtils");
  });

  it("suppresses watermark for licensed users", () => {
    expect(applyWatermark("output", 100, true)).toBe("output");
  });

  it("triggers nudge after every 10 unlicensed uses", () => {
    expect(shouldShowNudge(9, false)).toBe(false);
    expect(shouldShowNudge(10, false)).toBe(true);
    expect(shouldShowNudge(20, false)).toBe(true);
    expect(shouldShowNudge(30, false)).toBe(true);
    expect(shouldShowNudge(31, false)).toBe(false);
  });

  it("suppresses nudge for licensed users only", () => {
    expect(shouldShowNudge(10, true)).toBe(false);
    expect(shouldShowNudge(20, true)).toBe(false);
  });

  it("accepts a valid signed license key offline", async () => {
    const key = await createTestLicenseKey({ email: "qa@dataengutils.com" });
    const payload = await verifyLicenseKey(key, TEST_PUBLIC_JWK);
    expect(payload.email).toBe("qa@dataengutils.com");
    expect(payload.type).toBe("personal");
  });

  it("accepts keys with surrounding whitespace or line breaks", async () => {
    const key = await createTestLicenseKey({ email: "qa@dataengutils.com" });
    const wrapped = `\n  ${key.slice(0, 40)}\n${key.slice(40)}  \n`;
    const payload = await verifyLicenseKey(wrapped, TEST_PUBLIC_JWK);
    expect(payload.email).toBe("qa@dataengutils.com");
  });

  it("rejects keys signed by a different key", async () => {
    const key = await createTestLicenseKey();
    await expect(verifyLicenseKey(key)).rejects.toThrow(/invalid/i);
  });

  it("rejects invalid or tampered license keys", async () => {
    await expect(verifyLicenseKey("not-a-jwt", TEST_PUBLIC_JWK)).rejects.toThrow(/invalid/i);
    const key = await createTestLicenseKey();
    await expect(verifyLicenseKey(`${key}x`, TEST_PUBLIC_JWK)).rejects.toThrow(/invalid/i);
  });
});
