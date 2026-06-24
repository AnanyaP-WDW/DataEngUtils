import { describe, expect, it } from "vitest";
import { DEFAULT_SQL_OPTIONS } from "./config";
import { formatSql } from "./format";

describe("formatSql", () => {
  it("formats a basic SQL query", () => {
    const result = formatSql("select * from orders", DEFAULT_SQL_OPTIONS);
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("SELECT");
    expect(result.output).toContain("orders");
  });

  it("returns an error for malformed SQL", () => {
    const result = formatSql("SELECT * FROM (", DEFAULT_SQL_OPTIONS);
    expect(result.error).toBeDefined();
  });
});
