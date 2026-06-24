import type { InferredField, InferredType } from "../../lib/json-inference";
import { inferFieldsFromRecords, parseJsonRecords } from "../../lib/json-inference";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { DdlDialect, DdlOptions } from "./config";

function mapType(type: InferredType, dialect: DdlDialect): string {
  const maps: Record<DdlDialect, Record<InferredType, string>> = {
    postgresql: {
      null: "TEXT",
      boolean: "BOOLEAN",
      integer: "INTEGER",
      bigint: "BIGINT",
      float: "DOUBLE PRECISION",
      string: "TEXT",
      uuid: "UUID",
      date: "DATE",
      timestamp: "TIMESTAMP",
      object: "JSONB",
      array: "JSONB",
      unknown: "TEXT",
    },
    bigquery: {
      null: "STRING",
      boolean: "BOOL",
      integer: "INT64",
      bigint: "INT64",
      float: "FLOAT64",
      string: "STRING",
      uuid: "STRING",
      date: "DATE",
      timestamp: "TIMESTAMP",
      object: "JSON",
      array: "JSON",
      unknown: "STRING",
    },
    snowflake: {
      null: "VARCHAR",
      boolean: "BOOLEAN",
      integer: "NUMBER",
      bigint: "NUMBER",
      float: "FLOAT",
      string: "VARCHAR",
      uuid: "VARCHAR",
      date: "DATE",
      timestamp: "TIMESTAMP_NTZ",
      object: "VARIANT",
      array: "ARRAY",
      unknown: "VARCHAR",
    },
    redshift: {
      null: "VARCHAR(256)",
      boolean: "BOOLEAN",
      integer: "INTEGER",
      bigint: "BIGINT",
      float: "DOUBLE PRECISION",
      string: "VARCHAR(256)",
      uuid: "VARCHAR(36)",
      date: "DATE",
      timestamp: "TIMESTAMP",
      object: "SUPER",
      array: "SUPER",
      unknown: "VARCHAR(256)",
    },
    athena: {
      null: "string",
      boolean: "boolean",
      integer: "bigint",
      bigint: "bigint",
      float: "double",
      string: "string",
      uuid: "string",
      date: "date",
      timestamp: "timestamp",
      object: "string",
      array: "string",
      unknown: "string",
    },
    mysql: {
      null: "TEXT",
      boolean: "BOOLEAN",
      integer: "INT",
      bigint: "BIGINT",
      float: "DOUBLE",
      string: "TEXT",
      uuid: "CHAR(36)",
      date: "DATE",
      timestamp: "DATETIME",
      object: "JSON",
      array: "JSON",
      unknown: "TEXT",
    },
  };

  return maps[dialect][type] ?? maps[dialect].string;
}

function columnLine(field: InferredField, dialect: DdlDialect, options: DdlOptions): string {
  const sqlType = mapType(field.type, dialect);
  const nullable = field.nullable || !options.notNullRequired ? "" : " NOT NULL";
  const quote = dialect === "mysql" ? "`" : '"';
  return `  ${quote}${field.name}${quote} ${sqlType}${nullable}`;
}

export function generateDdl(
  input: string,
  options: DdlOptions,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) return { output: "" };

  try {
    const records = parseJsonRecords(input);
    if (records.length === 0) {
      return { error: { message: "No object records found in JSON input." } };
    }

    const fields = inferFieldsFromRecords(records);
    const quote = options.dialect === "mysql" ? "`" : '"';
    const lines = fields.map((field) => columnLine(field, options.dialect, options));

    if (options.addAuditColumns) {
      lines.push(
        columnLine({ name: "created_at", type: "timestamp", nullable: false }, options.dialect, { ...options, notNullRequired: false }),
        columnLine({ name: "updated_at", type: "timestamp", nullable: true }, options.dialect, options),
        columnLine({ name: "_loaded_at", type: "timestamp", nullable: true }, options.dialect, options),
      );
    }

    const ddl = [
      `CREATE TABLE ${quote}${options.tableName}${quote} (`,
      lines.join(",\n"),
      ");",
    ].join("\n");

    return { output: ddl };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Unable to generate DDL.",
      },
    };
  }
}

export function parserDialectFor(dialect: DdlDialect): string {
  switch (dialect) {
    case "mysql":
      return "mysql";
    case "bigquery":
      return "bigquery";
    case "snowflake":
      return "snowflake";
    case "redshift":
    case "athena":
    case "postgresql":
    default:
      return "postgresql";
  }
}
