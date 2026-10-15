import { describe, expect, it } from "vitest";
import {
  MAX_SIZE_BYTES,
  WARN_SIZE_BYTES,
  checkFileSize,
  compressionRatio,
  fileName,
  formatBytes,
  outputNameFor,
  swapExtension,
} from "./files";

describe("path and size helpers", () => {
  it("formatBytes scales units", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 ** 2)).toBe("5.0 MB");
    expect(formatBytes(3 * 1024 ** 3)).toBe("3.00 GB");
  });

  it("swapExtension replaces the extension while preserving the directory", () => {
    expect(swapExtension("/data/sales.csv", "parquet")).toBe("/data/sales.parquet");
    expect(swapExtension("/data/no-ext", "csv")).toBe("/data/no-ext.csv");
    expect(swapExtension("C:\\data\\sales.csv", "parquet")).toBe("C:/data/sales.parquet");
  });

  it("fileName extracts the basename for posix and windows paths", () => {
    expect(fileName("/data/sales.csv")).toBe("sales.csv");
    expect(fileName("C:\\data\\sales.csv")).toBe("sales.csv");
    expect(fileName("bare.csv")).toBe("bare.csv");
  });

  it("outputNameFor derives the download name from the input name", () => {
    expect(outputNameFor("people.csv", "parquet")).toBe("people.parquet");
    expect(outputNameFor("part-000.parquet", "csv")).toBe("part-000.csv");
  });

  it("compressionRatio reports smaller, larger, or same size correctly", () => {
    expect(compressionRatio(1000, 250)).toBe("75% smaller");
    expect(compressionRatio(1000, 1200)).toBe("20% larger");
    expect(compressionRatio(1000, 1000)).toBe("same size");
    expect(compressionRatio(0, 100)).toBe("");
  });

  it("checkFileSize warns above 512 MB and refuses above 1.5 GB", () => {
    expect(checkFileSize(1024)).toBe("ok");
    expect(checkFileSize(WARN_SIZE_BYTES + 1)).toBe("warn");
    expect(checkFileSize(MAX_SIZE_BYTES + 1)).toBe("refuse");
  });
});
