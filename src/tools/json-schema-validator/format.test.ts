import { describe, expect, it } from "vitest";
import { validateJsonSchema } from "./format";

const SCHEMA = JSON.stringify({
  type: "object",
  required: ["name", "age"],
  properties: {
    name: { type: "string", minLength: 1 },
    age: { type: "integer", minimum: 0 },
    email: { type: "string", pattern: "^[^@]+@[^@]+$" },
  },
  additionalProperties: false,
});

describe("json schema validator", () => {
  it("passes valid data", () => {
    const result = validateJsonSchema(`${SCHEMA}\n---\n{"name":"Alice","age":30}`);
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("Valid");
  });

  it("catches missing required field", () => {
    const result = validateJsonSchema(`${SCHEMA}\n---\n{"name":"Alice"}`);
    expect(result.output).toContain("age");
    expect(result.output).toContain("required");
  });

  it("catches wrong type", () => {
    const result = validateJsonSchema(`${SCHEMA}\n---\n{"name":"Alice","age":"thirty"}`);
    expect(result.output).toContain("expected integer");
  });

  it("catches minimum violation", () => {
    const result = validateJsonSchema(`${SCHEMA}\n---\n{"name":"Alice","age":-5}`);
    expect(result.output).toContain("minimum");
  });

  it("catches additional property when not allowed", () => {
    const result = validateJsonSchema(`${SCHEMA}\n---\n{"name":"Alice","age":30,"extra":true}`);
    expect(result.output).toContain("additional property");
  });

  it("catches pattern mismatch", () => {
    const result = validateJsonSchema(`${SCHEMA}\n---\n{"name":"Alice","age":30,"email":"notanemail"}`);
    expect(result.output).toContain("pattern");
  });

  it("errors without separator", () => {
    const result = validateJsonSchema('{"type":"object"}');
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("---");
  });

  it("returns empty for empty input", () => {
    expect(validateJsonSchema("").output).toBe("");
  });
});
