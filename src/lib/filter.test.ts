import { describe, expect, it } from "vitest";
import type { FieldInfo } from "./engine";
import { buildFilter, isComparable, literalFor, opsFor } from "./filter";

const fields: FieldInfo[] = [
  { name: "id", dtype: "i64", nullable: true },
  { name: "name", dtype: "str", nullable: true },
  { name: "active", dtype: "bool", nullable: true },
  { name: "tags", dtype: "list[i64]", nullable: true },
];

describe("filter builder helpers", () => {
  it("types literals by column dtype", () => {
    expect(literalFor("i64", "30")).toEqual({ kind: "int", value: 30 });
    expect(literalFor("f64", "1.5")).toEqual({ kind: "float", value: 1.5 });
    expect(literalFor("str", "Paris")).toEqual({ kind: "str", value: "Paris" });
    expect(literalFor("bool", "true")).toEqual({ kind: "bool", value: true });
  });

  it("returns null when there are no usable conditions", () => {
    expect(buildFilter([], "and", fields)).toBeNull();
    expect(buildFilter([{ column: "", op: "eq", value: "" }], "or", fields)).toBeNull();
  });

  it("returns a single Cmp for one condition", () => {
    expect(buildFilter([{ column: "id", op: "gt", value: "4" }], "and", fields)).toEqual({
      type: "cmp",
      column: "id",
      op: "gt",
      value: { kind: "int", value: 4 },
    });
  });

  it("combines multiple conditions with the chosen mode", () => {
    const filter = buildFilter(
      [
        { column: "id", op: "gt", value: "4" },
        { column: "name", op: "ne", value: "Bob" },
      ],
      "or",
      fields,
    );
    expect(filter).toEqual({
      type: "or",
      filters: [
        { type: "cmp", column: "id", op: "gt", value: { kind: "int", value: 4 } },
        { type: "cmp", column: "name", op: "ne", value: { kind: "str", value: "Bob" } },
      ],
    });
  });

  it("only treats comparable dtypes as filterable", () => {
    expect(isComparable("i64")).toBe(true);
    expect(isComparable("str")).toBe(true);
    expect(isComparable("bool")).toBe(true);
    expect(isComparable("list[i64]")).toBe(false);
    expect(opsFor("bool")).toEqual(["eq", "ne"]);
  });
});
