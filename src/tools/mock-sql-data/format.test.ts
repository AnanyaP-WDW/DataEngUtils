import { describe, expect, it } from "vitest";
import { generateMockSql } from "./format";

const CREATE_TABLE = `CREATE TABLE users (
  id UUID PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  age INTEGER,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP
);`;

describe("mock sql data", () => {
  it("generates INSERT statements from CREATE TABLE", () => {
    const result = generateMockSql(CREATE_TABLE, 3);
    expect(result.error).toBeUndefined();
    const lines = result.output!.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("INSERT INTO users");
    expect(lines[0]).toContain("id");
    expect(lines[0]).toContain("email");
    expect(lines[0]).toContain("age");
  });

  it("includes UUID values for UUID columns", () => {
    const result = generateMockSql(CREATE_TABLE, 1);
    expect(result.output).toContain("-");
    expect(result.output).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it("clamps row count to 1000", () => {
    const result = generateMockSql(CREATE_TABLE, 99999);
    expect(result.output!.split("\n")).toHaveLength(1000);
  });

  it("errors on non-SQL input", () => {
    const result = generateMockSql("not sql at all", 5);
    expect(result.error).toBeDefined();
  });

  it("returns empty for empty input", () => {
    expect(generateMockSql("", 5).output).toBe("");
  });
});
