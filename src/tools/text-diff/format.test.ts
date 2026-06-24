import { describe, expect, it } from "vitest";
import { buildTextDiff } from "./format";

describe("buildTextDiff", () => {
  it("builds side-by-side diff output", () => {
    const result = buildTextDiff("a\nb", "a\nc", "side-by-side");
    expect(result.output).toContain("│");
  });

  it("builds inline diff output", () => {
    const result = buildTextDiff("a\nb", "a\nc", "inline");
    expect(result.output).toContain("- b");
    expect(result.output).toContain("+ c");
  });
});
