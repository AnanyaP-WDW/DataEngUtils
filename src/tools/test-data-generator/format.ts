import { v4 as uuidV4 } from "uuid";
import type { ToolErrorInfo } from "../../lib/tool-types";

export type OutputFormat = "json" | "csv";

export interface ColumnSpec {
  name: string;
  type: "string" | "integer" | "float" | "boolean" | "uuid" | "date" | "timestamp" | "name" | "email" | "ip";
}

interface ParsedSchema {
  columns: ColumnSpec[];
  count: number;
}

function parseSchema(input: string): ParsedSchema | null {
  try {
    const parsed = JSON.parse(input);
    const columns: ColumnSpec[] = (Array.isArray(parsed) ? parsed : [parsed]).map((col: Record<string, unknown>) => ({
      name: String(col.name ?? "column"),
      type: (col.type as ColumnSpec["type"]) ?? "string",
    }));
    return { columns, count: 10 };
  } catch {
    // Try simple format: "name:type" per line
    const lines = input.trim().split("\n").filter((l) => l.trim());
    if (lines.length === 0) return null;
    const columns: ColumnSpec[] = lines.map((line) => {
      const [name, typeStr] = line.trim().split(":");
      const type = (typeStr?.trim() ?? "string") as ColumnSpec["type"];
      return { name: (name ?? "column").trim(), type };
    });
    return { columns, count: 10 };
  }
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

const FIRST_NAMES = ["Alice", "Bob", "Carol", "David", "Eve", "Frank", "Grace", "Henry", "Iris", "Jack"];
const LAST_NAMES = ["Smith", "Jones", "Brown", "Wilson", "Taylor", "Davis", "Miller", "Moore", "Clark", "Lewis"];
const DOMAINS = ["test.com", "example.com", "mail.com", "dev.io"];

function generateValue(type: ColumnSpec["type"]): unknown {
  switch (type) {
    case "integer": return randomInt(0, 1000000);
    case "float": return randomFloat(0, 10000);
    case "boolean": return Math.random() > 0.5;
    case "uuid": return uuidV4();
    case "date": return new Date(randomInt(946684800, 1893456000) * 1000).toISOString().slice(0, 10);
    case "timestamp": return new Date(randomInt(946684800, 1893456000) * 1000).toISOString();
    case "name": return `${FIRST_NAMES[randomInt(0, FIRST_NAMES.length - 1)]} ${LAST_NAMES[randomInt(0, LAST_NAMES.length - 1)]}`;
    case "email": return `${FIRST_NAMES[randomInt(0, FIRST_NAMES.length - 1)].toLowerCase()}@${DOMAINS[randomInt(0, DOMAINS.length - 1)]}`;
    case "ip": return `${randomInt(1, 255)}.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 255)}`;
    case "string":
    default: return `value_${randomInt(0, 99999)}`;
  }
}

function generateRow(columns: ColumnSpec[]): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const col of columns) row[col.name] = generateValue(col.type);
  return row;
}

export function generateTestData(
  input: string,
  count: number,
  format: OutputFormat,
): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  const parsed = parseSchema(trimmed);
  if (!parsed || parsed.columns.length === 0) {
    return { error: { message: 'Could not parse schema. Use JSON: [{"name":"id","type":"integer"}] or "name:type" per line.' } };
  }

  const safeCount = Math.min(Math.max(count, 1), 10000);
  const rows = Array.from({ length: safeCount }, () => generateRow(parsed.columns));

  if (format === "csv") {
    const header = parsed.columns.map((c) => c.name).join(",");
    const lines = rows.map((row) => parsed.columns.map((c) => String(row[c.name] ?? "")).join(","));
    return { output: [header, ...lines].join("\n") };
  }

  return { output: JSON.stringify(rows, null, 2) };
}
