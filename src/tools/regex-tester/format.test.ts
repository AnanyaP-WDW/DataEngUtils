import { describe, expect, it } from "vitest";
import { DEFAULT_REGEX_OPTIONS, SAMPLE_REGEX_INPUT } from "./config";
import { runRegexTest } from "./format";

describe("runRegexTest", () => {
  it("finds multiline email matches with groups", () => {
    const result = runRegexTest(SAMPLE_REGEX_INPUT, DEFAULT_REGEX_OPTIONS);
    expect(result.error).toBeUndefined();
    expect(result.result?.matches.length).toBe(2);
    expect(result.result?.matches[0]?.line).toBe(2);
    expect(result.result?.highlighted.some((segment) => segment.match)).toBe(true);
  });

  it("supports replace mode", () => {
    const result = runRegexTest(SAMPLE_REGEX_INPUT, {
      ...DEFAULT_REGEX_OPTIONS,
      replaceMode: true,
    });
    expect(result.result?.replaced).toContain("alice at example dot com");
  });

  it("returns an error for invalid regex", () => {
    const result = runRegexTest("abc", {
      ...DEFAULT_REGEX_OPTIONS,
      pattern: "[",
    });
    expect(result.error).toBeDefined();
  });
});
