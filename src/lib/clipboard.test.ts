import { describe, expect, it } from "vitest";
import {
  CLIPBOARD_RULES,
  detectClipboardContent,
  detectClipboardForTool,
} from "../lib/clipboard";

describe("clipboard detection", () => {
  it("exposes exactly the nine rules from the plan", () => {
    expect(CLIPBOARD_RULES).toHaveLength(9);
  });

  it("detects representative samples for every rule", () => {
    const samples = [
      { toolId: "sql-formatter", value: "select * from orders" },
      { toolId: "json-formatter", value: '{"name":"Ada"}' },
      { toolId: "jwt-debugger", value: "eyJhbGciOiJIUzI1NiJ9.payload.sig" },
      { toolId: "base64", value: "aGVsbG8gd29ybGQgd29ybGQgd29ybGQ=" },
      { toolId: "timestamp-converter", value: "1716508800" },
      {
        toolId: "connection-string-parser",
        value: "postgres://user:pass@localhost:5432/app",
      },
      { toolId: "cron-parser", value: "0 9 * * 1-5" },
      { toolId: "uuid-generator", value: "550e8400-e29b-41d4-a716-446655440000" },
      { toolId: "timestamp-converter", value: "2024-05-24T09:30:00Z" },
    ] as const;

    for (const sample of samples) {
      const detection = detectClipboardContent(sample.value);
      expect(detection?.toolId, sample.value).toBe(sample.toolId);
      expect(detectClipboardForTool(sample.toolId, sample.value)).toBe(sample.value);
    }
  });

  it("returns null for unrelated clipboard text", () => {
    expect(detectClipboardContent("hello world")).toBeNull();
  });
});
