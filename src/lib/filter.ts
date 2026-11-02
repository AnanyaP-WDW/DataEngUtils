import type { FieldInfo, Filter, Literal, Op } from "./engine";

export interface FilterCondition {
  column: string;
  op: Op;
  value: string;
}

export type FilterMode = "and" | "or";

const NUMERIC = /^[uif]\d+$/;
const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;

export function isIntegerDtype(dtype: string): boolean {
  return /^[ui]\d+$/.test(dtype);
}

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
    const text = value.trim();
    const parsed = Number(text);
    if (dtype.startsWith("f")) {
      return Number.isFinite(parsed)
        ? { kind: "float", value: parsed }
        : { kind: "str", value: text };
    }
    return Number.isSafeInteger(parsed)
      ? { kind: "int", value: parsed }
      : { kind: "int_string", value: text };
  }
  return { kind: "str", value };
}

/** Reject values the engine would silently coerce or misread. */
export function filterConditionsError(
  conditions: FilterCondition[],
  fields: FieldInfo[],
): string | null {
  const byName = new Map(fields.map((field) => [field.name, field]));
  for (const condition of conditions) {
    if (!condition.column) continue;
    const dtype = byName.get(condition.column)?.dtype ?? "str";
    if (!NUMERIC.test(dtype)) continue;
    const value = condition.value.trim();
    if (!value) return `Enter a value for "${condition.column}".`;
    if (dtype.startsWith("f")) {
      if (!Number.isFinite(Number(value))) {
        return `Enter a number for "${condition.column}".`;
      }
      continue;
    }
    if (!/^-?\d+$/.test(value)) {
      return `Enter a whole number for "${condition.column}".`;
    }
    const parsed = BigInt(value);
    if (parsed < INT64_MIN || parsed > INT64_MAX) {
      return `"${condition.column}" is outside the 64-bit integer range.`;
    }
  }
  return null;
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
  if (literal.kind === "int_string") return literal.value;
  return String(literal.value);
}
