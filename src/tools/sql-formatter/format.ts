import { format } from "sql-formatter";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { SqlFormatterOptions } from "./config";

export function formatSql(
  input: string,
  options: SqlFormatterOptions,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) {
    return { output: "" };
  }

  try {
    let sql = input;

    if (options.dbtMode) {
      sql = sql.replace(
        /\b(from|join)\s+([a-zA-Z_][\w.]*)/gi,
        (_, keyword: string, table: string) => {
          const bare = table.split(".").pop() ?? table;
          return `${keyword} {{ ref('${bare}') }}`;
        },
      );
    }

    let output = format(sql, {
      language: options.dialect,
      keywordCase: options.keywordCase,
      tabWidth: options.indent === "tab" ? 2 : Number(options.indent),
      useTabs: options.indent === "tab",
    });

    if (options.addSemicolon && !output.trimEnd().endsWith(";")) {
      output = `${output.trimEnd()};`;
    }

    return { output };
  } catch (error) {
    return {
      error: {
        message:
          error instanceof Error ? error.message : "Unable to format SQL input.",
      },
    };
  }
}
