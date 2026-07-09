import type { ToolErrorInfo } from "../../lib/tool-types";

interface AvroField {
  name: string;
  type: unknown;
  doc?: string;
  default?: unknown;
}

interface AvroSchema {
  type: string;
  name?: string;
  namespace?: string;
  doc?: string;
  aliases?: string[];
  fields?: AvroField[];
  symbols?: string[];
  items?: unknown;
  values?: unknown;
  size?: number;
}

const PRIMITIVE_TYPES = new Set([
  "null", "boolean", "int", "long", "float", "double", "bytes", "string",
]);

const NAMED_TYPES = new Set(["record", "enum", "fixed"]);

function isString(s: unknown): s is string {
  return typeof s === "string";
}

function typeLabel(t: unknown): string {
  if (isString(t)) return t;
  if (Array.isArray(t)) return `union<${t.map(typeLabel).join("|")}>`;
  if (typeof t === "object" && t !== null) {
    const obj = t as { type?: string; name?: string; items?: unknown; values?: unknown; size?: number };
    if (obj.type === "array") return `array<${typeLabel(obj.items)}>`;
    if (obj.type === "map") return `map<${typeLabel(obj.values)}>`;
    return obj.name ?? obj.type ?? "unknown";
  }
  return "unknown";
}

function validateType(t: unknown, namedTypes: Set<string>, path: string, errors: string[]): void {
  if (isString(t)) {
    if (!PRIMITIVE_TYPES.has(t) && !NAMED_TYPES.has(t) && !namedTypes.has(t)) {
      errors.push(`${path}: unknown type "${t}"`);
    }
    return;
  }
  if (Array.isArray(t)) {
    if (t.length < 1) {
      errors.push(`${path}: union must have at least 1 member`);
    }
    for (let i = 0; i < t.length; i++) {
      validateType(t[i], namedTypes, `${path}[${i}]`, errors);
    }
    return;
  }
  if (typeof t === "object" && t !== null) {
    validateSchemaObj(t as AvroSchema, namedTypes, path, errors);
    return;
  }
  errors.push(`${path}: type must be a string, array, or object`);
}

function validateSchemaObj(
  schema: AvroSchema,
  namedTypes: Set<string>,
  path: string,
  errors: string[],
): void {
  if (!isString(schema.type)) {
    errors.push(`${path}: missing or invalid "type"`);
    return;
  }

  const t = schema.type;

  if (PRIMITIVE_TYPES.has(t)) return;

  if (t === "record") {
    if (!schema.name) {
      errors.push(`${path}: record missing "name"`);
    } else {
      namedTypes.add(schema.name);
    }
    if (!Array.isArray(schema.fields)) {
      errors.push(`${path}: record missing "fields" array`);
      return;
    }
    for (let i = 0; i < schema.fields.length; i++) {
      const f = schema.fields[i];
      if (!f || typeof f !== "object") {
        errors.push(`${path}.fields[${i}]: field must be an object`);
        continue;
      }
      if (!isString(f.name)) {
        errors.push(`${path}.fields[${i}]: field missing "name"`);
      }
      if (f.type === undefined) {
        errors.push(`${path}.fields[${i}]: field "${f.name ?? "??"}" missing "type"`);
      } else {
        validateType(f.type, namedTypes, `${path}.fields[${i}].type`, errors);
      }
    }
    return;
  }

  if (t === "enum") {
    if (!schema.name) {
      errors.push(`${path}: enum missing "name"`);
    } else {
      namedTypes.add(schema.name);
    }
    if (!Array.isArray(schema.symbols) || schema.symbols.length === 0) {
      errors.push(`${path}: enum missing "symbols" array`);
    } else {
      for (const sym of schema.symbols) {
        if (!isString(sym)) {
          errors.push(`${path}: enum symbol must be a string`);
        }
      }
    }
    return;
  }

  if (t === "array") {
    if (schema.items === undefined) {
      errors.push(`${path}: array missing "items"`);
    } else {
      validateType(schema.items, namedTypes, `${path}.items`, errors);
    }
    return;
  }

  if (t === "map") {
    if (schema.values === undefined) {
      errors.push(`${path}: map missing "values"`);
    } else {
      validateType(schema.values, namedTypes, `${path}.values`, errors);
    }
    return;
  }

  if (t === "fixed") {
    if (!schema.name) {
      errors.push(`${path}: fixed missing "name"`);
    } else {
      namedTypes.add(schema.name);
    }
    if (typeof schema.size !== "number" || schema.size < 0) {
      errors.push(`${path}: fixed missing or invalid "size"`);
    }
    return;
  }

  if (!namedTypes.has(t)) {
    errors.push(`${path}: unknown type "${t}"`);
  }
}

function fieldTree(fields: AvroField[], indent: string): string {
  return fields
    .map((f) => {
      const line = `${indent}├─ ${f.name}: ${typeLabel(f.type)}`;
      if (f.doc) return `${line} — ${f.doc}`;
      return line;
    })
    .join("\n");
}

export function validateAvroSchema(input: string): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { error: { message: "Input is not valid JSON." } };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { error: { message: "Avro schema must be a JSON object." } };
  }

  const schema = parsed as AvroSchema;
  const namedTypes = new Set<string>();
  const errors: string[] = [];

  validateSchemaObj(schema, namedTypes, "schema", errors);

  if (errors.length > 0) {
    return { error: { message: errors.join("\n") } };
  }

  const lines: string[] = [];
  lines.push("✅ Valid Avro schema");
  lines.push(`Type: ${schema.type}`);
  if (schema.namespace) lines.push(`Namespace: ${schema.namespace}`);
  if (schema.name) lines.push(`Name: ${schema.name}`);
  if (schema.doc) lines.push(`Doc: ${schema.doc}`);
  if (schema.fields) {
    lines.push("");
    lines.push("Fields:");
    lines.push(fieldTree(schema.fields, ""));
  }
  if (schema.symbols) {
    lines.push("");
    lines.push(`Symbols: ${schema.symbols.join(", ")}`);
  }

  return { output: lines.join("\n") };
}
