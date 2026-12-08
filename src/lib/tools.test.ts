import { describe, expect, it } from "vitest";
import {
  CATEGORY_ORDER,
  TOOLS,
  filterTools,
  getToolById,
  groupToolsByCategory,
} from "./tools";

describe("tool registry metadata", () => {
  it("registers all 35 tools with unique ids and valid categories", () => {
    expect(TOOLS).toHaveLength(35);
    const ids = new Set(TOOLS.map((tool) => tool.id));
    expect(ids.size).toBe(TOOLS.length);
    for (const tool of TOOLS) {
      expect(CATEGORY_ORDER).toContain(tool.category);
      expect(tool.name.trim().length).toBeGreaterThan(0);
    }
  });

  it("looks up tools by id", () => {
    expect(getToolById("parquet-query")?.name).toBe("Parquet Query");
    expect(getToolById("nonexistent-tool")).toBeUndefined();
  });

  it("filters tools by name, id, category, and keywords", () => {
    expect(filterTools("")).toHaveLength(TOOLS.length);
    expect(filterTools("   ")).toHaveLength(TOOLS.length);

    const parquet = filterTools("parquet");
    expect(parquet.map((tool) => tool.id)).toContain("parquet-inspector");
    expect(parquet.map((tool) => tool.id)).toContain("parquet-query");
    expect(parquet.map((tool) => tool.id)).toContain("parquet-file-repair");

    const dbt = filterTools("dbt");
    expect(dbt.map((tool) => tool.id)).toContain("dbt-yaml-validator");
  });

  it("groups tools in canonical category order and omits empty categories", () => {
    const groups = groupToolsByCategory(TOOLS);
    expect(groups.map((group) => group.category)).toEqual(CATEGORY_ORDER);

    const subset = groupToolsByCategory(filterTools("parquet-inspector"));
    expect(subset).toHaveLength(1);
    expect(subset[0]?.category).toBe("inspect");
  });
});
