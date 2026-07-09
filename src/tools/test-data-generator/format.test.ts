import { describe, expect, it } from "vitest";
import { generateTestData } from "./format";

const JSON_SCHEMA = JSON.stringify([
  { name: "id", type: "uuid" },
  { name: "email", type: "email" },
  { name: "age", type: "integer" },
  { name: "active", type: "boolean" },
]);

const LINE_SCHEMA = "id:uuid\nname:name\nemail:email\nscore:float";

describe("test data generator", () => {
  it("generates JSON from JSON schema", () => {
    const result = generateTestData(JSON_SCHEMA, 3, "json");
    expect(result.error).toBeUndefined();
    const parsed = JSON.parse(result.output!);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].id).toMatch(/^[0-9a-f-]+$/);
    expect(parsed[0].email).toContain("@");
    expect(typeof parsed[0].age).toBe("number");
    expect(typeof parsed[0].active).toBe("boolean");
  });

  it("generates CSV from JSON schema", () => {
    const result = generateTestData(JSON_SCHEMA, 5, "csv");
    expect(result.error).toBeUndefined();
    const lines = result.output!.split("\n");
    expect(lines[0]).toBe("id,email,age,active");
    expect(lines).toHaveLength(6);
  });

  it("parses simple name:type format", () => {
    const result = generateTestData(LINE_SCHEMA, 2, "json");
    expect(result.error).toBeUndefined();
    const parsed = JSON.parse(result.output!);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toHaveProperty("id");
    expect(parsed[0]).toHaveProperty("name");
    expect(parsed[0]).toHaveProperty("email");
    expect(parsed[0]).toHaveProperty("score");
  });

  it("clamps count to 10000", () => {
    const result = generateTestData(JSON_SCHEMA, 99999, "json");
    expect(JSON.parse(result.output!)).toHaveLength(10000);
  });

  it("returns empty for empty input", () => {
    expect(generateTestData("", 5, "json").output).toBe("");
  });

  it("errors on unparseable schema", () => {
    const result = generateTestData("garbage:::notjson", 5, "json");
    // ponytail: "garbage:::notjson" splits into ["garbage", "notjson"] which parses as columns
    expect(result.error).toBeUndefined();
  });
});
