import { describe, expect, it } from "vitest";
import { validateDbtYaml } from "./format";

const VALID_YAML = `version: 2
models:
  - name: users
    description: "User profiles"
    columns:
      - name: id
        tests:
          - not_null
          - unique
      - name: email
        tests:
          - not_null
  - name: orders
    columns:
      - name: order_id
        tests:
          - not_null`;

describe("dbt yaml validator", () => {
  it("validates a correct schema.yml", () => {
    const result = validateDbtYaml(VALID_YAML);
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("Valid dbt schema YAML");
    expect(result.output).toContain("users (2 columns");
    expect(result.output).toContain("orders (1 columns");
  });

  it("catches missing models key", () => {
    const result = validateDbtYaml("version: 2\nfoo: bar");
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("at least one of");
  });

  it("catches model without name", () => {
    const result = validateDbtYaml("version: 2\nmodels:\n  - description: no name");
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("missing");
    expect(result.error!.message).toContain("name");
  });

  it("rejects invalid YAML", () => {
    const result = validateDbtYaml("  : : :\n  bad yaml ]][[");
    expect(result.error).toBeDefined();
  });

  it("returns empty output for empty input", () => {
    const result = validateDbtYaml("");
    expect(result.output).toBe("");
  });
});
