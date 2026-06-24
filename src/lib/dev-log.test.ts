import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import {
  devLog,
  devLogError,
  formatInvokeError,
  invokeWithDevLog,
} from "./dev-log";

describe("formatInvokeError", () => {
  it("returns plain strings from Tauri rejections", () => {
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

describe("invokeWithDevLog", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ ok: true });
  });

  it("calls invoke with the given command and args", async () => {
    const result = await invokeWithDevLog("preview_csv_schema", { filePath: "/a.csv" }, "test");
    expect(result).toEqual({ ok: true });
    expect(invokeMock).toHaveBeenCalledWith("preview_csv_schema", { filePath: "/a.csv" });
  });

  it("re-throws the original rejection", async () => {
    invokeMock.mockRejectedValue("delimiter mismatch");
    await expect(
      invokeWithDevLog("csv_to_parquet", { inputPath: "/a.csv" }, "test"),
    ).rejects.toBe("delimiter mismatch");
  });

  it("bridges to dev_log_frontend on invoke (dev mode)", async () => {
    await invokeWithDevLog("ping", {}, "test");
    expect(invokeMock).toHaveBeenCalledWith(
      "dev_log_frontend",
      expect.objectContaining({ scope: "test", level: "debug" }),
    );
  });
});

describe("devLog / devLogError", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it("does not throw when Tauri bridge is unavailable", () => {
    invokeMock.mockRejectedValue(new Error("not in tauri"));
    expect(() => devLog("scope", "hello")).not.toThrow();
    expect(() => devLogError("scope", "fail")).not.toThrow();
  });
});
