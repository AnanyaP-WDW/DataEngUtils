import { describe, expect, it } from "vitest";
import { decodeUuid, generateUuidOutput } from "./format";

describe("uuid generator", () => {
  it("generates bulk UUIDs", () => {
    const output = generateUuidOutput("v4", 3);
    expect(output.split("\n")).toHaveLength(3);
  });

  it("decodes a valid UUID", () => {
    const generated = generateUuidOutput("v4", 1);
    const result = decodeUuid(generated);
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("Version: v4");
  });

  it("returns an error for invalid UUID input", () => {
    const result = decodeUuid("not-a-uuid");
    expect(result.error).toBeDefined();
  });
});
