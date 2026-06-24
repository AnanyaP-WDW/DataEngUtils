import { describe, expect, it } from "vitest";
import {
  resolveLicenseModalOpen,
  shouldOpenLicenseModal,
} from "./license-modal";

describe("license modal helpers", () => {
  it("allows the modal only when unlicensed", () => {
    expect(shouldOpenLicenseModal(false)).toBe(true);
    expect(shouldOpenLicenseModal(true)).toBe(false);
  });

  it("resolves modal visibility from license state and reason", () => {
    expect(resolveLicenseModalOpen(false, "nudge")).toBe(true);
    expect(resolveLicenseModalOpen(false, "locked")).toBe(true);
    expect(resolveLicenseModalOpen(false, null)).toBe(false);
    expect(resolveLicenseModalOpen(true, "nudge")).toBe(false);
    expect(resolveLicenseModalOpen(true, "locked")).toBe(false);
  });
});
