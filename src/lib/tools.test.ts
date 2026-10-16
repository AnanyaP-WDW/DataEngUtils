import { describe, expect, it } from "vitest";
import {
  FREE_TOOL_IDS,
  TOOLS,
  getToolTier,
  isFreeTool,
  isToolLocked,
} from "./tools";

const EXPECTED_FREE_IDS = [
  "sql-formatter",
  "json-formatter",
  "yaml-json",
  "timestamp-converter",
  "cron-parser",
  "jwt-debugger",
  "regex-tester",
  "base64",
  "url-encode",
  "parquet-inspector",
  "connection-string-parser",
  "uuid-generator",
  "text-diff",
  "jsonl-inspector",
  "hash-generator",
  "data-type-inspector",
  "parquet-row-group-pruner",
  "parquet-to-json",
] as const;

const EXPECTED_PRO_IDS = [
  "json-to-ddl",
  "json-to-insert",
  "avro-file-inspector",
  "csv-to-parquet",
  "parquet-to-csv",
  "merge-csvs-to-parquet",
  "avro-schema-validator",
  "test-data-generator",
  "mock-sql-data",
  "csv-to-ddl",
  "dbt-yaml-validator",
  "json-schema-validator",
  "sql-query-explainer",
  "parquet-query",
  "parquet-schema-evolution",
  "parquet-data-profiler",
  "parquet-file-repair",
] as const;

describe("tool tiers", () => {
  it("tags all 35 tools with a tier", () => {
    expect(TOOLS).toHaveLength(35);
    for (const tool of TOOLS) {
      expect(["free", "pro"]).toContain(tool.tier);
    }
  });

  it("has exactly 18 free and 17 pro tools", () => {
    const free = TOOLS.filter((tool) => tool.tier === "free");
    const pro = TOOLS.filter((tool) => tool.tier === "pro");
    expect(free).toHaveLength(18);
    expect(pro).toHaveLength(17);
  });

  it("matches the demo free list from demo_pro_plan.md", () => {
    expect([...FREE_TOOL_IDS].sort()).toEqual([...EXPECTED_FREE_IDS].sort());
    for (const id of EXPECTED_PRO_IDS) {
      expect(FREE_TOOL_IDS.has(id)).toBe(false);
    }
  });

  it("keeps parquet-inspector free and parquet conversion tools pro", () => {
    expect(getToolTier("parquet-inspector")).toBe("free");
    expect(getToolTier("csv-to-parquet")).toBe("pro");
    expect(getToolTier("parquet-to-csv")).toBe("pro");
    expect(getToolTier("merge-csvs-to-parquet")).toBe("pro");
  });
});

describe("isToolLocked", () => {
  it("never locks free tools", () => {
    for (const id of EXPECTED_FREE_IDS) {
      expect(isToolLocked(id, false)).toBe(false);
      expect(isToolLocked(id, true)).toBe(false);
    }
  });

  it("locks pro tools only when unlicensed", () => {
    for (const id of EXPECTED_PRO_IDS) {
      expect(isToolLocked(id, false)).toBe(true);
      expect(isToolLocked(id, true)).toBe(false);
    }
  });

  it("treats unknown tool ids as pro (locked in demo)", () => {
    expect(getToolTier("future-tool")).toBe("pro");
    expect(isFreeTool("future-tool")).toBe(false);
    expect(isToolLocked("future-tool", false)).toBe(true);
    expect(isToolLocked("future-tool", true)).toBe(false);
  });
});
