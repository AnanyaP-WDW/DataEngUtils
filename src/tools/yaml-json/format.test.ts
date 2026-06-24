import { describe, expect, it } from "vitest";
import { convertYamlJson } from "./format";

describe("convertYamlJson", () => {
  it("converts YAML to JSON", () => {
    const result = convertYamlJson("name: orders\ncount: 3", "yaml-to-json");
    expect(result.output).toContain('"name": "orders"');
    expect(result.output).toContain('"count": 3');
  });

  it("returns line and column for invalid YAML", () => {
    const result = convertYamlJson("name: [unclosed", "yaml-to-json");
    expect(result.error).toBeDefined();
    expect(result.error?.line).toBeGreaterThan(0);
  });
});
