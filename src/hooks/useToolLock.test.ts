import { describe, expect, it, vi } from "vitest";
import { isToolLocked } from "../lib/tools";

describe("useToolLock behavior", () => {
  it("treats locked pro tools as gated in demo mode", () => {
    expect(isToolLocked("json-to-ddl", false)).toBe(true);
    expect(isToolLocked("json-to-ddl", true)).toBe(false);
  });

  it("leaves free tools usable in demo mode", () => {
    expect(isToolLocked("sql-formatter", false)).toBe(false);
  });

  it("requireUnlock contract: usable when not locked", () => {
    const openLicenseModal = vi.fn();
    const locked = isToolLocked("sql-formatter", false);
    const requireUnlock = () => {
      if (!locked) return true;
      openLicenseModal("locked");
      return false;
    };

    expect(requireUnlock()).toBe(true);
    expect(openLicenseModal).not.toHaveBeenCalled();
  });

  it("requireUnlock contract: blocked when locked", () => {
    const openLicenseModal = vi.fn();
    const locked = isToolLocked("csv-to-parquet", false);
    const requireUnlock = () => {
      if (!locked) return true;
      openLicenseModal("locked");
      return false;
    };

    expect(requireUnlock()).toBe(false);
    expect(openLicenseModal).toHaveBeenCalledWith("locked");
  });
});
