import { describe, expect, it, vi } from "vitest";
import { devLog, devLogError, formatInvokeError } from "./dev-log";

describe("formatInvokeError", () => {
  it("returns plain strings from backend rejections", () => {
    expect(formatInvokeError("CSV parse error at row 42")).toBe(
      "CSV parse error at row 42",
    );
  });

  it("returns Error.message for Error instances", () => {
    expect(formatInvokeError(new Error("boom"))).toBe("boom");
  });

  it("returns message field from object-shaped errors", () => {
    expect(formatInvokeError({ message: "nested failure" })).toBe("nested failure");
  });

  it("falls back when value is unrecognizable", () => {
    expect(formatInvokeError(undefined, "fallback")).toBe("fallback");
  });
});

describe("devLog / devLogError", () => {
  it("logs to the console without throwing", () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => devLog("scope", "hello")).not.toThrow();
    expect(() => devLogError("scope", "fail")).not.toThrow();

    debug.mockRestore();
    error.mockRestore();
  });
});
