export type InferredType =
  | "null"
  | "boolean"
  | "integer"
  | "bigint"
  | "float"
  | "string"
  | "uuid"
  | "date"
  | "timestamp"
  | "object"
  | "array"
  | "unknown";

export interface InferredField {
  name: string;
  type: InferredType;
  nullable: boolean;
  children?: InferredField[];
  arrayItemType?: InferredType;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/;

export function inferPrimitiveType(value: unknown): InferredType {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") {
    return Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER
      ? "integer"
      : "float";
  }
  if (typeof value !== "string") return "unknown";

  if (UUID_RE.test(value)) return "uuid";
  if (DATE_RE.test(value)) return "date";
  if (TIMESTAMP_RE.test(value)) return "timestamp";
  if (/^-?\d+$/.test(value) && value.length > 15) return "bigint";
  if (/^-?\d+$/.test(value)) return "integer";
  if (/^-?\d+\.\d+$/.test(value)) return "float";
  return "string";
}

function mergeTypes(a: InferredType, b: InferredType): InferredType {
  if (a === b) return a;
  if (a === "null") return b;
  if (b === "null") return a;
  if (
    (a === "integer" && b === "float") ||
    (a === "float" && b === "integer")
  ) {
    return "float";
  }
  return "string";
}

export function inferFieldsFromRecords(records: Record<string, unknown>[]): InferredField[] {
  const fieldMap = new Map<string, { types: InferredType[]; nullable: boolean }>();

  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      const entry = fieldMap.get(key) ?? { types: [], nullable: false };
      if (value === null || value === undefined) {
        entry.nullable = true;
      } else if (Array.isArray(value)) {
        entry.types.push("array");
      } else if (typeof value === "object") {
        entry.types.push("object");
      } else {
        entry.types.push(inferPrimitiveType(value));
      }
      fieldMap.set(key, entry);
    }
  }

  return [...fieldMap.entries()].map(([name, meta]) => {
    const type = meta.types.reduce((acc, current) => mergeTypes(acc, current), meta.types[0] ?? "string");
    return { name, type, nullable: meta.nullable };
  });
}

export function parseJsonRecords(input: string): Record<string, unknown>[] {
  const parsed: unknown = JSON.parse(input);
  if (Array.isArray(parsed)) {
    return parsed.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null && !Array.isArray(item));
  }
  if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
    return [parsed as Record<string, unknown>];
  }
  throw new Error("JSON must be an object or array of objects.");
}

export function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return String(value);
  if (typeof value === "object") return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}
