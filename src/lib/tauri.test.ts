import { beforeEach, describe, expect, it, vi } from "vitest";

const { invokeMock, listenMock, saveMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  listenMock: vi.fn(),
  saveMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));
vi.mock("@tauri-apps/api/event", () => ({ listen: listenMock }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: saveMock }));

import {
  compressionRatio,
  csvToParquet,
  fileName,
  formatBytes,
  inspectAvro,
  inspectParquet,
  mergeCsvsToParquet,
  parquetToCsv,
  previewCsvSchema,
  previewParquetSchema,
  promptSavePath,
  swapExtension,
  validateMergeSchemas,
} from "./tauri";

/**
 * Tauri 2 commands default to `rename_all = "camelCase"`, so every invoke key the
 * frontend sends MUST be camelCase. Sending snake_case silently breaks the command
 * (this caused the CSV/Parquet preview + convert buttons to fail). These tests lock
 * the wire contract so the regression cannot return.
 */
describe("tauri command wrappers send camelCase argument keys", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({});
  });

  function lastArgsFor(command: string): Record<string, unknown> {
    const calls = invokeMock.mock.calls.filter(([cmd]) => cmd === command);
    expect(calls.length, `expected invoke("${command}")`).toBeGreaterThan(0);
    const call = calls[calls.length - 1];
    return call[1] as Record<string, unknown>;
  }

  function lastArgs(): Record<string, unknown> {
    const calls = invokeMock.mock.calls.filter(([cmd]) => cmd !== "dev_log_frontend");
    expect(calls.length).toBeGreaterThan(0);
    const call = calls[calls.length - 1];
    return call[1] as Record<string, unknown>;
  }

  function expectAllCamelCase(args: Record<string, unknown>) {
    for (const key of Object.keys(args)) {
      expect(key, `key "${key}" must be camelCase`).not.toMatch(/_/);
    }
  }

  it("previewCsvSchema", async () => {
    await previewCsvSchema("/tmp/data.csv", true);
    expect(invokeMock).toHaveBeenCalledWith("preview_csv_schema", {
      filePath: "/tmp/data.csv",
      hasHeader: true,
      delimiter: "auto",
      skipRows: 0,
    });
    expectAllCamelCase(lastArgs());
  });

  it("previewCsvSchema with explicit delimiter and skipRows", async () => {
    await previewCsvSchema("/tmp/data.csv", false, "semicolon", 7);
    expect(invokeMock).toHaveBeenCalledWith("preview_csv_schema", {
      filePath: "/tmp/data.csv",
      hasHeader: false,
      delimiter: "semicolon",
      skipRows: 7,
    });
  });

  it("previewParquetSchema", async () => {
    await previewParquetSchema("/tmp/data.parquet");
    expect(invokeMock).toHaveBeenCalledWith("preview_parquet_schema", {
      filePath: "/tmp/data.parquet",
    });
  });

  it("inspectParquet", async () => {
    await inspectParquet("/tmp/data.parquet");
    expect(invokeMock).toHaveBeenCalledWith("inspect_parquet", {
      filePath: "/tmp/data.parquet",
    });
    expectAllCamelCase(lastArgs());
  });

  it("inspectAvro", async () => {
    await inspectAvro("/tmp/data.avro");
    expect(invokeMock).toHaveBeenCalledWith("inspect_avro", {
      filePath: "/tmp/data.avro",
    });
    expectAllCamelCase(lastArgs());
  });

  it("validateMergeSchemas", async () => {
    await validateMergeSchemas(["/a.csv", "/b.csv"], true, "auto", 0);
    expect(invokeMock).toHaveBeenCalledWith("validate_merge_schemas", {
      inputPaths: ["/a.csv", "/b.csv"],
      hasHeader: true,
      delimiter: "auto",
      skipRows: 0,
    });
    expectAllCamelCase(lastArgs());
  });

  it("csvToParquet", async () => {
    await csvToParquet({
      inputPath: "/tmp/in.csv",
      outputPath: "/tmp/out.parquet",
      hasHeader: true,
      compression: "snappy",
      delimiter: "comma",
      skipRows: 2,
    });
    expect(invokeMock).toHaveBeenCalledWith("csv_to_parquet", {
      inputPath: "/tmp/in.csv",
      outputPath: "/tmp/out.parquet",
      hasHeader: true,
      compression: "snappy",
      delimiter: "comma",
      skipRows: 2,
    });
    expectAllCamelCase(lastArgs());
  });

  it("csvToParquet applies defaults for delimiter and skipRows", async () => {
    await csvToParquet({
      inputPath: "/tmp/in.csv",
      hasHeader: true,
      compression: "zstd",
    });
    expect(invokeMock).toHaveBeenCalledWith("csv_to_parquet", {
      inputPath: "/tmp/in.csv",
      outputPath: null,
      hasHeader: true,
      compression: "zstd",
      delimiter: "auto",
      skipRows: 0,
    });
  });

  it("parquetToCsv", async () => {
    await parquetToCsv({
      inputPath: "/tmp/in.parquet",
      outputPath: "/tmp/out.csv",
      selectColumns: ["a", "b"],
      rowLimit: 100,
      delimiter: "comma",
    });
    expect(invokeMock).toHaveBeenCalledWith("parquet_to_csv", {
      inputPath: "/tmp/in.parquet",
      outputPath: "/tmp/out.csv",
      selectColumns: ["a", "b"],
      rowLimit: 100,
      delimiter: ",",
    });
    expectAllCamelCase(lastArgs());
  });

  it("parquetToCsv maps each delimiter to its character and defaults rowLimit to null", async () => {
    const cases: Array<[Parameters<typeof parquetToCsv>[0]["delimiter"], string]> = [
      ["comma", ","],
      ["tab", "\t"],
      ["pipe", "|"],
      ["semicolon", ";"],
    ];
    for (const [delimiter, expected] of cases) {
      invokeMock.mockClear();
      await parquetToCsv({
        inputPath: "/tmp/in.parquet",
        selectColumns: ["a"],
        delimiter,
      });
      expect(lastArgsFor("parquet_to_csv")).toMatchObject({
        delimiter: expected,
        rowLimit: null,
      });
    }
  });

  it("mergeCsvsToParquet", async () => {
    await mergeCsvsToParquet({
      inputPaths: ["/a.csv", "/b.csv"],
      outputPath: "/tmp/merged.parquet",
      hasHeader: true,
      compression: "gzip",
      schemaMode: "permissive",
      delimiter: "semicolon",
      skipRows: 7,
    });
    expect(invokeMock).toHaveBeenCalledWith("merge_csvs_to_parquet", {
      inputPaths: ["/a.csv", "/b.csv"],
      outputPath: "/tmp/merged.parquet",
      hasHeader: true,
      compression: "gzip",
      schemaMode: "permissive",
      delimiter: "semicolon",
      skipRows: 7,
    });
    expectAllCamelCase(lastArgs());
  });
});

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

  it("compressionRatio reports smaller, larger, or same size correctly", () => {
    expect(compressionRatio(1000, 250)).toBe("75% smaller");
    expect(compressionRatio(1000, 1200)).toBe("20% larger");
    expect(compressionRatio(1000, 1000)).toBe("same size");
    expect(compressionRatio(0, 100)).toBe("");
  });
});

describe("promptSavePath", () => {
  beforeEach(() => {
    saveMock.mockReset();
  });

  it("returns null when the user cancels", async () => {
    saveMock.mockResolvedValue(null);
    const result = await promptSavePath({
      defaultPath: "/tmp/out.parquet",
      extension: "parquet",
    });
    expect(result).toBeNull();
  });

  it("returns the selected path when extension is present", async () => {
    saveMock.mockResolvedValue("/Users/me/Documents/export.parquet");
    const result = await promptSavePath({
      defaultPath: "/tmp/in.csv",
      extension: "parquet",
      title: "Save Parquet file",
    });
    expect(result).toBe("/Users/me/Documents/export.parquet");
    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Save Parquet file",
        defaultPath: "/tmp/in.csv",
        filters: [{ name: "PARQUET", extensions: ["parquet"] }],
      }),
    );
  });

  it("appends extension when the user omits it", async () => {
    saveMock.mockResolvedValue("/Users/me/Documents/export");
    const result = await promptSavePath({
      defaultPath: "/tmp/in.csv",
      extension: "csv",
    });
    expect(result).toBe("/Users/me/Documents/export.csv");
  });
});

describe("invoke wrapper error handling", () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it("propagates backend rejections to the caller", async () => {
    invokeMock.mockRejectedValue("boom");
    await expect(inspectParquet("/tmp/x.parquet")).rejects.toBe("boom");
  });
});
