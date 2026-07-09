import { describe, expect, it } from "vitest";
import { validateAvroSchema } from "./format";

const VALID_RECORD = JSON.stringify({
  type: "record",
  name: "User",
  namespace: "com.example",
  fields: [
    { name: "id", type: "long" },
    { name: "email", type: "string" },
    { name: "active", type: "boolean", default: false },
    { name: "roles", type: { type: "array", items: "string" } },
  ],
});

describe("avro schema validator", () => {
  it("validates a correct record schema", () => {
    const result = validateAvroSchema(VALID_RECORD);
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("Valid Avro schema");
    expect(result.output).toContain("Fields:");
    expect(result.output).toContain("id: long");
    expect(result.output).toContain("roles: array<string>");
  });

  it("catches missing fields in record", () => {
    const result = validateAvroSchema(JSON.stringify({ type: "record", name: "X" }));
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("fields");
  });

  it("catches missing name in record", () => {
    const result = validateAvroSchema(JSON.stringify({ type: "record", fields: [] }));
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("name");
  });

  it("validates enum schema", () => {
    const result = validateAvroSchema(JSON.stringify({ type: "enum", name: "Color", symbols: ["RED", "GREEN", "BLUE"] }));
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("Symbols: RED, GREEN, BLUE");
  });

  it("catches enum without symbols", () => {
    const result = validateAvroSchema(JSON.stringify({ type: "enum", name: "Color" }));
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("symbols");
  });

  it("returns empty output for empty input", () => {
    const result = validateAvroSchema("");
    expect(result.output).toBe("");
  });

  it("rejects invalid JSON", () => {
    const result = validateAvroSchema("not json");
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("not valid JSON");
  });
});
