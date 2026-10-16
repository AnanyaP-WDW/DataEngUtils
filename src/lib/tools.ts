export type ToolCategory = "format" | "convert" | "inspect" | "generate" | "encode";
export type ToolTier = "free" | "pro";

export interface ToolDefinition {
  id: string;
  name: string;
  category: ToolCategory;
  tier: ToolTier;
  keywords?: string[];
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  format: "FORMAT",
  convert: "CONVERT",
  inspect: "INSPECT",
  generate: "GENERATE",
  encode: "ENCODE",
};

export const CATEGORY_ORDER: ToolCategory[] = [
  "format",
  "convert",
  "inspect",
  "generate",
  "encode",
];

export const TOOLS: ToolDefinition[] = [
  {
    id: "sql-formatter",
    name: "SQL Formatter",
    category: "format",
    tier: "free",
    keywords: ["sql", "query", "pretty", "dbt"],
  },
  {
    id: "json-formatter",
    name: "JSON Format / Validate",
    category: "format",
    tier: "free",
    keywords: ["json", "validate", "pretty"],
  },
  {
    id: "yaml-json",
    name: "YAML ↔ JSON",
    category: "convert",
    tier: "free",
    keywords: ["yaml", "yml", "json", "dbt"],
  },
  {
    id: "json-to-ddl",
    name: "JSON → CREATE TABLE",
    category: "convert",
    tier: "pro",
    keywords: ["json", "ddl", "schema", "postgres", "bigquery"],
  },
  {
    id: "json-to-insert",
    name: "JSON → SQL INSERT",
    category: "convert",
    tier: "pro",
    keywords: ["json", "insert", "sql"],
  },
  {
    id: "cron-parser",
    name: "Cron Expression Parser",
    category: "inspect",
    tier: "free",
    keywords: ["cron", "schedule", "airflow"],
  },
  {
    id: "jwt-debugger",
    name: "JWT Debugger",
    category: "inspect",
    tier: "free",
    keywords: ["jwt", "token", "auth"],
  },
  {
    id: "connection-string-parser",
    name: "Connection String Parser",
    category: "inspect",
    tier: "free",
    keywords: ["postgres", "mysql", "snowflake", "redis", "kafka"],
  },
  {
    id: "timestamp-converter",
    name: "Unix Timestamp / Timezone",
    category: "convert",
    tier: "free",
    keywords: ["timestamp", "unix", "iso8601", "timezone"],
  },
  {
    id: "regex-tester",
    name: "Regex Tester",
    category: "inspect",
    tier: "free",
    keywords: ["regex", "pattern", "replace"],
  },
  {
    id: "uuid-generator",
    name: "UUID Generator",
    category: "generate",
    tier: "free",
    keywords: ["uuid", "v4", "v7", "guid"],
  },
  {
    id: "base64",
    name: "Base64 Encode / Decode",
    category: "encode",
    tier: "free",
    keywords: ["base64", "encode", "decode"],
  },
  {
    id: "url-encode",
    name: "URL Encode / Decode",
    category: "encode",
    tier: "free",
    keywords: ["url", "encode", "decode", "uri"],
  },
  {
    id: "text-diff",
    name: "Text Diff Checker",
    category: "inspect",
    tier: "free",
    keywords: ["diff", "compare", "text"],
  },
  {
    id: "jsonl-inspector",
    name: "JSONL Inspector",
    category: "inspect",
    tier: "free",
    keywords: ["jsonl", "ndjson", "lines"],
  },
  {
    id: "parquet-inspector",
    name: "Parquet Inspector",
    category: "inspect",
    tier: "free",
    keywords: ["parquet", "schema", "row group", "metadata", "polars"],
  },
  {
    id: "parquet-row-group-pruner",
    name: "Parquet Row Group Pruner",
    category: "inspect",
    tier: "free",
    keywords: ["parquet", "row group", "predicate", "pruning", "pushdown", "statistics"],
  },
  {
    id: "parquet-query",
    name: "Parquet Query",
    category: "inspect",
    tier: "pro",
    keywords: ["parquet", "query", "filter", "select", "sql", "where", "export"],
  },
  {
    id: "parquet-schema-evolution",
    name: "Parquet Schema Evolution",
    category: "inspect",
    tier: "pro",
    keywords: ["parquet", "schema", "evolution", "compatibility", "diff", "migration"],
  },
  {
    id: "parquet-data-profiler",
    name: "Parquet Data Profiler",
    category: "inspect",
    tier: "pro",
    keywords: ["parquet", "profile", "statistics", "distribution", "nulls", "distinct"],
  },
  {
    id: "avro-file-inspector",
    name: "Avro File Inspector",
    category: "inspect",
    tier: "pro",
    keywords: ["avro", "schema", "records", "apache"],
  },
  {
    id: "csv-to-parquet",
    name: "CSV → Parquet",
    category: "convert",
    tier: "pro",
    keywords: ["csv", "parquet", "convert", "polars"],
  },
  {
    id: "parquet-to-csv",
    name: "Parquet → CSV",
    category: "convert",
    tier: "pro",
    keywords: ["parquet", "csv", "export"],
  },
  {
    id: "merge-csvs-to-parquet",
    name: "Merge CSVs → Parquet",
    category: "convert",
    tier: "pro",
    keywords: ["merge", "csv", "parquet", "partition"],
  },
  {
    id: "parquet-to-json",
    name: "Parquet → JSON",
    category: "convert",
    tier: "free",
    keywords: ["parquet", "json", "export", "debug", "api"],
  },
  {
    id: "parquet-file-repair",
    name: "Parquet File Repair",
    category: "convert",
    tier: "pro",
    keywords: ["parquet", "repair", "corrupt", "recover", "salvage", "damaged"],
  },
  {
    id: "avro-schema-validator",
    name: "Avro Schema Validator",
    category: "inspect",
    tier: "pro",
    keywords: ["avro", "schema", "validate", "apache"],
  },
  {
    id: "test-data-generator",
    name: "Test Data Generator",
    category: "generate",
    tier: "pro",
    keywords: ["mock", "fake", "test", "data", "sample"],
  },
  {
    id: "mock-sql-data",
    name: "Mock SQL Data",
    category: "generate",
    tier: "pro",
    keywords: ["mock", "sql", "insert", "create table", "fake data"],
  },
  {
    id: "hash-generator",
    name: "Hash Generator",
    category: "generate",
    tier: "free",
    keywords: ["hash", "md5", "sha256", "sha512", "digest"],
  },
  {
    id: "csv-to-ddl",
    name: "CSV → CREATE TABLE",
    category: "convert",
    tier: "pro",
    keywords: ["csv", "ddl", "schema", "create table", "infer"],
  },
  {
    id: "dbt-yaml-validator",
    name: "dbt YAML Validator",
    category: "format",
    tier: "pro",
    keywords: ["dbt", "yaml", "schema", "models", "validate"],
  },
  {
    id: "json-schema-validator",
    name: "JSON Schema Validator",
    category: "format",
    tier: "pro",
    keywords: ["json", "schema", "validate", "ajv", "draft"],
  },
  {
    id: "data-type-inspector",
    name: "Data Type Inspector",
    category: "inspect",
    tier: "free",
    keywords: ["detect", "type", "uuid", "ip", "base64", "hex", "jwt"],
  },
  {
    id: "sql-query-explainer",
    name: "SQL Query Explainer",
    category: "inspect",
    tier: "pro",
    keywords: ["sql", "explain", "ast", "parse", "tables", "joins", "cte"],
  },
];

/** Demo tools — derived from tier metadata. */
export const FREE_TOOL_IDS = new Set(
  TOOLS.filter((tool) => tool.tier === "free").map((tool) => tool.id),
);

export function getToolById(id: string): ToolDefinition | undefined {
  return TOOLS.find((tool) => tool.id === id);
}

/** Unknown tools default to pro (locked in demo). */
export function getToolTier(toolId: string): ToolTier {
  return getToolById(toolId)?.tier ?? "pro";
}

export function isFreeTool(toolId: string): boolean {
  return getToolTier(toolId) === "free";
}

export function isToolLocked(toolId: string, licensed: boolean): boolean {
  return !licensed && getToolTier(toolId) === "pro";
}

export function filterTools(query: string): ToolDefinition[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return TOOLS;

  return TOOLS.filter((tool) => {
    const haystack = [
      tool.name,
      tool.id,
      CATEGORY_LABELS[tool.category],
      ...(tool.keywords ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function groupToolsByCategory(tools: ToolDefinition[]) {
  return CATEGORY_ORDER.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    tools: tools.filter((tool) => tool.category === category),
  })).filter((group) => group.tools.length > 0);
}
