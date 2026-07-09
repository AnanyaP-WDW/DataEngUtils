import { describe, expect, it, vi } from "vitest";

const { gzipCompressMock, gzipDecompressMock } = vi.hoisted(() => ({
  gzipCompressMock: vi.fn(),
  gzipDecompressMock: vi.fn(),
}));

vi.mock("../../lib/tauri", () => ({
  gzipCompress: gzipCompressMock,
  gzipDecompress: gzipDecompressMock,
}));

import { processGzip } from "./format";

describe("gzip tool", () => {
  it("returns empty output for empty input", async () => {
    const result = await processGzip("", "compress");
    expect(result.output).toBe("");
  });

  it("compresses text via Rust command", async () => {
    gzipCompressMock.mockResolvedValue("H4sIAAAAAAAA/0lOLw==");
    const result = await processGzip("hello world", "compress");
    expect(result.output).toBe("H4sIAAAAAAAA/0lOLw==");
    expect(gzipCompressMock).toHaveBeenCalledWith("hello world");
  });

  it("decompresses base64 via Rust command", async () => {
    gzipDecompressMock.mockResolvedValue("hello world");
    const result = await processGzip("H4sIAAAAAAAA/0lOLw==", "decompress");
    expect(result.output).toBe("hello world");
    expect(gzipDecompressMock).toHaveBeenCalledWith("H4sIAAAAAAAA/0lOLw==");
  });

  it("handles errors from Rust command", async () => {
    gzipCompressMock.mockRejectedValue(new Error("Rust panic"));
    const result = await processGzip("hello", "compress");
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("Rust panic");
  });
});
