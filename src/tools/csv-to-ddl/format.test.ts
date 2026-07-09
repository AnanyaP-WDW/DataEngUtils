import { describe, expect, it } from "vitest";
import { csvToDdl, DEFAULT_CSV_DDL_OPTIONS } from "./format";

const SAMPLE_CSV = `id,email,age,created_at,is_active
1,alice@test.com,30,2024-01-15T10:30:00Z,true
2,bob@test.com,25,2024-02-20T08:00:00Z,false
3,carol@test.com,35,2024-03-10T12:00:00Z,true`;

describe("csv to ddl", () => {
  it("generates DDL from CSV with header", () => {
    const result = csvToDdl(SAMPLE_CSV, { ...DEFAULT_CSV_DDL_OPTIONS, tableName: "users" });
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("CREATE TABLE");
    expect(result.output).toContain('"users"');
    expect(result.output).toContain('"id"');
    expect(result.output).toContain("INTEGER");
    expect(result.output).toContain('"email"');
    expect(result.output).toContain("TEXT");
    expect(result.output).toContain('"age"');
    expect(result.output).toContain("BOOLEAN");
    expect(result.output).toContain("TIMESTAMP");
  });

  it("handles CSV without header", () => {
    const result = csvToDdl("1,hello\n2,world", { ...DEFAULT_CSV_DDL_OPTIONS, hasHeader: false, tableName: "t" });
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("column_1");
    expect(result.output).toContain("column_2");
  });

  it("infers UUID type", () => {
    const csv = "id\n550e8400-e29b-41d4-a716-446655440000\n550e8400-e29b-41d4-a716-446655440001";
    const result = csvToDdl(csv, { ...DEFAULT_CSV_DDL_OPTIONS, tableName: "t" });
    expect(result.output).toContain("UUID");
  });

  it("handles quoted CSV fields", () => {
    const csv = 'name,city\n"Alice, Jr.","New York"\n"Bob","London"';
    const result = csvToDdl(csv, { ...DEFAULT_CSV_DDL_OPTIONS, tableName: "t" });
    expect(result.error).toBeUndefined();
    expect(result.output).toContain('"name"');
    expect(result.output).toContain('"city"');
  });

  it("returns empty for empty input", () => {
    expect(csvToDdl("", DEFAULT_CSV_DDL_OPTIONS).output).toBe("");
  });
});
