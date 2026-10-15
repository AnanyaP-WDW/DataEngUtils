import { describe, expect, it } from "vitest";
import { engineErrorMessage } from "./engine";

describe("engineErrorMessage", () => {
  it("returns the message from a typed engine error object", () => {
    expect(
      engineErrorMessage({ code: "csv-nested", message: "Nested columns" }),
    ).toBe("Nested columns");
  });

  it("returns Error.message for Error instances", () => {
    expect(engineErrorMessage(new Error("boom"))).toBe("boom");
  });

  it("returns plain strings", () => {
    expect(engineErrorMessage("delimiter mismatch")).toBe("delimiter mismatch");
  });

  it("falls back for opaque values", () => {
    expect(engineErrorMessage(undefined, "fallback")).toBe("fallback");
    expect(engineErrorMessage({}, "fallback")).toBe("fallback");
  });
});
