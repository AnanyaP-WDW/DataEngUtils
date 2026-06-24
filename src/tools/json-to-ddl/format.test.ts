import { describe, expect, it } from "vitest";
import { Parser } from "node-sql-parser";
import { DDL_DIALECTS, DEFAULT_DDL_OPTIONS, SAMPLE_JSON } from "./config";
import { generateDdl, parserDialectFor } from "./format";

describe("generateDdl", () => {
  it.each(
    DDL_DIALECTS.filter((dialect) => dialect.value !== "athena").map((dialect) => [
      dialect.value,
      dialect.label,
    ]),
  )("generates DDL that parses for %s", (dialect) => {
    const result = generateDdl(SAMPLE_JSON, {
      ...DEFAULT_DDL_OPTIONS,
      dialect: dialect as (typeof DDL_DIALECTS)[number]["value"],
    });

    expect(result.error).toBeUndefined();
    expect(result.output).toContain("CREATE TABLE");

    const parser = new Parser();
    expect(() =>
      parser.astify(result.output ?? "", {
        database: parserDialectFor(dialect as (typeof DDL_DIALECTS)[number]["value"]),
      }),
    ).not.toThrow();
  });

  it("generates Athena-compatible lowercase DDL", () => {
    const result = generateDdl(SAMPLE_JSON, {
      ...DEFAULT_DDL_OPTIONS,
      dialect: "athena",
    });

    expect(result.error).toBeUndefined();
    expect(result.output).toMatch(/CREATE TABLE/i);
    expect(result.output).toContain("string");
    expect(result.output).toContain("timestamp");
  });

  it("returns an error for invalid JSON", () => {
    const result = generateDdl("{bad", DEFAULT_DDL_OPTIONS);
    expect(result.error).toBeDefined();
  });
});
