import { describe, expect, it } from "vitest";
import { DEFAULT_INSERT_OPTIONS, SAMPLE_INSERT_JSON } from "./config";
import { generateInserts } from "./format";

describe("generateInserts", () => {
  it("generates INSERT statements from JSON array", () => {
    const result = generateInserts(SAMPLE_INSERT_JSON, DEFAULT_INSERT_OPTIONS);
    expect(result.output).toContain('INSERT INTO "my_table"');
    expect(result.output?.split("\n")).toHaveLength(2);
  });

  it("returns an error for invalid JSON", () => {
    const result = generateInserts("{bad", DEFAULT_INSERT_OPTIONS);
    expect(result.error).toBeDefined();
  });
});
