import { Parser } from "node-sql-parser/build/postgresql";
import { v4 as uuidV4 } from "uuid";
import type { ToolErrorInfo } from "../../lib/tool-types";

const parser = new Parser();

interface ColumnDef {
  name: string;
  type: string;
  nullable: boolean;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function extractColumns(ast: unknown): { table: string; columns: ColumnDef[] } | null {
  const node = Array.isArray(ast) ? ast[0] : ast;
  if (!isObject(node)) return null;

  const tableArr = node.table;
  const tableName = Array.isArray(tableArr) && isObject(tableArr[0])
    ? (tableArr[0].table as string) ?? "my_table"
    : "my_table";

  const defs = node.create_definitions;
  if (!Array.isArray(defs)) return null;

  const columns: ColumnDef[] = defs
    .filter((d) => isObject(d) && d.resource === "column")
    .map((d) => {
      const col = d as Record<string, unknown>;
      const colRef = col.column as Record<string, unknown> | undefined;
      const colNameObj = colRef?.column as Record<string, unknown> | undefined;
      const colNameExpr = colNameObj?.expr as Record<string, unknown> | undefined;
      const name = (colNameExpr?.value as string) ?? "unknown";

      const def = col.definition as Record<string, unknown> | undefined;
      const type = (def?.dataType as string) ?? "TEXT";
      const nullable = !col.primary_key;

      return { name, type, nullable };
    });

  return { table: tableName, columns };
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function quoteValue(val: string): string {
  return `'${val.replace(/'/g, "''")}'`;
}

function generateMockValue(col: ColumnDef): string {
  if (col.nullable && Math.random() < 0.1) return "NULL";

  const type = col.type.toUpperCase();
  const name = col.name.toLowerCase();

  if (name.includes("email")) return quoteValue(`user${randomInt(1, 9999)}@test.com`);
  if (name.includes("name")) return quoteValue(`Name_${randomInt(1, 999)}`);
  if (name.includes("id") && (type.includes("CHAR") || type.includes("VARCHAR") || type.includes("TEXT") || type.includes("UUID")))
    return quoteValue(uuidV4());
  if (type.includes("BOOL")) return Math.random() > 0.5 ? "TRUE" : "FALSE";
  if (type.includes("INT")) return String(randomInt(0, 1000000));
  if (type.includes("FLOAT") || type.includes("DOUBLE") || type.includes("DECIMAL") || type.includes("NUMERIC"))
    return String(Math.round(Math.random() * 10000) / 100);
  if (type.includes("DATE")) return quoteValue(`2024-${String(randomInt(1, 12)).padStart(2, "0")}-${String(randomInt(1, 28)).padStart(2, "0")}`);
  if (type.includes("TIMESTAMP") || type.includes("DATETIME"))
    return quoteValue(`2024-${String(randomInt(1, 12)).padStart(2, "0")}-${String(randomInt(1, 28)).padStart(2, "0")}T${String(randomInt(0, 23)).padStart(2, "0")}:00:00Z`);
  if (type.includes("UUID")) return quoteValue(uuidV4());

  return quoteValue(`value_${randomInt(0, 9999)}`);
}

export function generateMockSql(input: string, rowCount: number): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  let ast: unknown;
  try {
    ast = parser.astify(trimmed, { database: "PostgreSQL" });
  } catch (e) {
    return { error: { message: `Could not parse CREATE TABLE: ${e instanceof Error ? e.message : "parse error"}` } };
  }

  const result = extractColumns(ast);
  if (!result) {
    return { error: { message: "Could not extract columns from CREATE TABLE statement." } };
  }

  const { table, columns } = result;
  const safeCount = Math.min(Math.max(rowCount, 1), 1000);
  const colNames = columns.map((c) => c.name).join(", ");

  const lines: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const values = columns.map((c) => generateMockValue(c)).join(", ");
    lines.push(`INSERT INTO ${table} (${colNames}) VALUES (${values});`);
  }

  return { output: lines.join("\n") };
}
