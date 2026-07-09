import type { InferredType } from "../../lib/json-inference";
import type { ToolErrorInfo } from "../../lib/tool-types";
import { DDL_DIALECTS, type DdlDialect } from "../json-to-ddl/config";

export { DDL_DIALECTS, type DdlDialect };

export interface CsvDdlOptions {
  dialect: DdlDialect;
  tableName: string;
  hasHeader: boolean;
}

export const DEFAULT_CSV_DDL_OPTIONS: CsvDdlOptions = {
  dialect: "postgresql",
  tableName: "my_table",
  hasHeader: true,
};

const TYPE_MAP: Record<DdlDialect, Record<InferredType, string>> = {
  postgresql: { null: "TEXT", boolean: "BOOLEAN", integer: "INTEGER", bigint: "BIGINT", float: "DOUBLE PRECISION", string: "TEXT", uuid: "UUID", date: "DATE", timestamp: "TIMESTAMP", object: "JSONB", array: "JSONB", unknown: "TEXT" },
  bigquery: { null: "STRING", boolean: "BOOL", integer: "INT64", bigint: "INT64", float: "FLOAT64", string: "STRING", uuid: "STRING", date: "DATE", timestamp: "TIMESTAMP", object: "JSON", array: "JSON", unknown: "STRING" },
  snowflake: { null: "VARCHAR", boolean: "BOOLEAN", integer: "NUMBER", bigint: "NUMBER", float: "FLOAT", string: "VARCHAR", uuid: "VARCHAR", date: "DATE", timestamp: "TIMESTAMP_NTZ", object: "VARIANT", array: "ARRAY", unknown: "VARCHAR" },
  redshift: { null: "VARCHAR(256)", boolean: "BOOLEAN", integer: "INTEGER", bigint: "BIGINT", float: "DOUBLE PRECISION", string: "VARCHAR(256)", uuid: "VARCHAR(36)", date: "DATE", timestamp: "TIMESTAMP", object: "SUPER", array: "SUPER", unknown: "VARCHAR(256)" },
  athena: { null: "string", boolean: "boolean", integer: "bigint", bigint: "bigint", float: "double", string: "string", uuid: "string", date: "date", timestamp: "timestamp", object: "string", array: "string", unknown: "string" },
  mysql: { null: "TEXT", boolean: "BOOLEAN", integer: "INT", bigint: "BIGINT", float: "DOUBLE", string: "TEXT", uuid: "CHAR(36)", date: "DATE", timestamp: "DATETIME", object: "JSON", array: "JSON", unknown: "TEXT" },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/;

function inferColumnType(values: string[]): InferredType {
  const nonNull = values.filter((v) => v !== "" && v.toLowerCase() !== "null");
  if (nonNull.length === 0) return "null";

  let hasFloat = false, hasInt = false, hasBigInt = false;
  let allBool = true, allUuid = true, allDate = true, allTimestamp = true;

  for (const v of nonNull) {
    if (/^-?\d+$/.test(v)) {
      hasInt = true;
      if (v.replace(/^-/, "").length > 15) hasBigInt = true;
    } else if (/^-?\d+\.\d+$/.test(v)) {
      hasFloat = true;
    } else {
      hasInt = false; hasBigInt = false; hasFloat = false;
    }
    if (!/^(true|false)$/i.test(v)) allBool = false;
    if (!UUID_RE.test(v)) allUuid = false;
    if (!DATE_RE.test(v)) allDate = false;
    if (!TIMESTAMP_RE.test(v)) allTimestamp = false;
  }

  if (allBool) return "boolean";
  if (allUuid) return "uuid";
  if (allDate) return "date";
  if (allTimestamp) return "timestamp";
  if (hasFloat) return "float";
  if (hasBigInt) return "bigint";
  if (hasInt) return "integer";
  return "string";
}

function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let current: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { current.push(field); field = ""; }
      else if (ch === "\n") { current.push(field); rows.push(current); current = []; field = ""; }
      else if (ch === "\r") { /* skip */ }
      else field += ch;
    }
  }
  if (field !== "" || current.length > 0) { current.push(field); rows.push(current); }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

export function csvToDdl(input: string, options: CsvDdlOptions): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  const rows = parseCsv(trimmed);
  if (rows.length === 0) return { error: { message: "No CSV data found." } };

  const header = options.hasHeader ? rows[0] : rows[0].map((_, i) => `column_${i + 1}`);
  const dataRows = options.hasHeader ? rows.slice(1) : rows;

  if (header.length === 0) return { error: { message: "No columns found in CSV header." } };

  const columns = header.map((name, colIdx) => {
    const colValues = dataRows.map((row) => row[colIdx] ?? "");
    const type = inferColumnType(colValues);
    return { name: name.trim() || `column_${colIdx + 1}`, type };
  });

  const typeMap = TYPE_MAP[options.dialect];
  const quote = options.dialect === "mysql" ? "`" : '"';
  const lines = columns.map((col) => `  ${quote}${col.name}${quote} ${typeMap[col.type] ?? typeMap.string}`);

  const ddl = [
    `CREATE TABLE ${quote}${options.tableName}${quote} (`,
    lines.join(",\n"),
    ");",
  ].join("\n");

  return { output: ddl };
}
