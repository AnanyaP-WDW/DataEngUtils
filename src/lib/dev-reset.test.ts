import { describe, expect, it } from "vitest";
import {
  DEV_LICENSE_RESET_CLICKS,
  DEV_LICENSE_RESET_SHORTCUT,
} from "./dev-reset";

describe("dev reset QA affordances", () => {
  it("exposes the SettingsPanel license reset shortcuts for manual QA", () => {
    expect(DEV_LICENSE_RESET_CLICKS).toBe(5);
    expect(DEV_LICENSE_RESET_SHORTCUT).toBe("Meta+Shift+Alt+R");
  });
});
