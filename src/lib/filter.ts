import type { FieldInfo, Filter, Literal, Op } from "./engine";

export interface FilterCondition {
  column: string;
  op: Op;
  value: string;
}

export type FilterMode = "and" | "or";

const NUMERIC = /^[uif]\d+$/;

/** Which parquet dtypes the engine can compare. */
export function isComparable(dtype: string): boolean {
  return dtype === "bool" || dtype === "str" || NUMERIC.test(dtype);
}

export function opsFor(dtype: string): Op[] {
  if (dtype === "bool") return ["eq", "ne"];
  return ["eq", "ne", "gt", "ge", "lt", "le"];
}

export function literalFor(dtype: string, value: string): Literal {
  if (dtype === "bool") return { kind: "bool", value: value === "true" };
  if (NUMERIC.test(dtype)) {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return { kind: "str", value };
    return dtype.startsWith("f")
      ? { kind: "float", value: parsed }
      : { kind: "int", value: Math.trunc(parsed) };
  }
  return { kind: "str", value };
}

/** Turn the builder's flat conditions into the engine's nested Filter IR. */
export function buildFilter(
  conditions: FilterCondition[],
  mode: FilterMode,
  fields: FieldInfo[],
): Filter | null {
  const byName = new Map(fields.map((field) => [field.name, field]));
  const parts: Filter[] = [];
  for (const condition of conditions) {
    if (!condition.column) continue;
    const dtype = byName.get(condition.column)?.dtype ?? "str";
    parts.push({
      type: "cmp",
      column: condition.column,
      op: condition.op,
      value: literalFor(dtype, condition.value),
    });
  }
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  return mode === "and" ? { type: "and", filters: parts } : { type: "or", filters: parts };
}

/** Human-readable one-line summary of a filter, for the toolbar. */
export function describeFilter(filter: Filter): string {
  switch (filter.type) {
    case "cmp":
      return `${filter.column} ${filter.op} ${literalText(filter.value)}`;
    case "and":
      return filter.filters.map(describeFilter).join(" AND ");
    case "or":
      return filter.filters.map(describeFilter).join(" OR ");
    case "not":
      return `NOT (${describeFilter(filter.filter)})`;
    case "in":
      return `${filter.column} IN (${filter.values.map(literalText).join(", ")})`;
    case "is_null":
      return `${filter.column} IS ${filter.negated ? "NOT " : ""}NULL`;
  }
}

export function literalText(literal: Literal): string {
  if (literal.kind === "null") return "NULL";
  if (literal.kind === "str") return `"${literal.value}"`;
  return String(literal.value);
}
