import { describe, expect, it } from "vitest";
import { formatJson, minifyJson } from "./format";

describe("formatJson", () => {
  it("pretty prints valid JSON", () => {
    const result = formatJson('{"a":1,"b":[2,3]}', 2);
    expect(result.output).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
  });

  it("returns a parse error for invalid JSON", () => {
    const result = formatJson("{bad json", 2);
    expect(result.error).toBeDefined();
    expect(result.error?.message).toMatch(/invalid json/i);
  });
});

describe("minifyJson", () => {
  it("minifies valid JSON", () => {
    const result = minifyJson('{ "a": 1 }');
    expect(result.output).toBe('{"a":1}');
  });
});
