import { describe, expect, it } from "vitest";
import { formatTypeInspection, inspectType } from "./format";

describe("data type inspector", () => {
  it("detects UUID", () => {
    const matches = inspectType("550e8400-e29b-41d4-a716-446655440000");
    expect(matches[0].type).toBe("UUID");
    expect(matches[0].confidence).toBe("high");
  });

  it("detects IPv4 address", () => {
    const matches = inspectType("192.168.1.1");
    expect(matches.some((m) => m.type === "IPv4 Address")).toBe(true);
  });

  it("detects ISO timestamp", () => {
    const matches = inspectType("2024-01-15T10:30:00Z");
    expect(matches.some((m) => m.type === "ISO 8601 Timestamp")).toBe(true);
  });

  it("detects JSON object", () => {
    const matches = inspectType('{"key":"value"}');
    expect(matches.some((m) => m.type === "JSON Object")).toBe(true);
  });

  it("falls back to string for unknown text", () => {
    const matches = inspectType("hello world");
    expect(matches.some((m) => m.type === "String")).toBe(true);
  });

  it("formats output with confidence indicators", () => {
    const output = formatTypeInspection("550e8400-e29b-41d4-a716-446655440000");
    expect(output).toContain("UUID");
    expect(output).toContain("high");
  });

  it("returns empty for empty input", () => {
    expect(inspectType("")).toEqual([]);
    expect(formatTypeInspection("")).toBe("");
  });
});
