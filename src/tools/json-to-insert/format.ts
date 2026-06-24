import { parseJsonRecords, sqlLiteral } from "../../lib/json-inference";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { InsertOptions } from "./config";

function quoteIdent(name: string, dialect: InsertOptions["dialect"]): string {
  if (dialect === "mysql") return `\`${name}\``;
  return `"${name}"`;
}

export function generateInserts(
  input: string,
  options: InsertOptions,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) return { output: "" };

  try {
    const records = parseJsonRecords(input);
    if (records.length === 0) {
      return { error: { message: "No object records found in JSON input." } };
    }

    const columns = [...new Set(records.flatMap((record) => Object.keys(record)))];
    const table = quoteIdent(options.tableName, options.dialect);
    const quotedColumns = columns.map((column) => quoteIdent(column, options.dialect)).join(", ");

    const statements = records.map((record) => {
      const values = columns.map((column) => sqlLiteral(record[column])).join(", ");
      return `INSERT INTO ${table} (${quotedColumns}) VALUES (${values});`;
    });

    return { output: statements.join("\n") };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Unable to generate INSERT statements.",
      },
    };
  }
}
