export type ToolCategory = "format" | "convert" | "inspect" | "generate" | "encode";

export interface ToolDefinition {
  id: string;
  name: string;
  category: ToolCategory;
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
    keywords: ["sql", "query", "pretty", "dbt"],
  },
  {
    id: "json-formatter",
    name: "JSON Format / Validate",
    category: "format",
    keywords: ["json", "validate", "pretty"],
  },
  {
    id: "yaml-json",
    name: "YAML ↔ JSON",
    category: "convert",
    keywords: ["yaml", "yml", "json", "dbt"],
  },
  {
    id: "json-to-ddl",
    name: "JSON → CREATE TABLE",
    category: "convert",
    keywords: ["json", "ddl", "schema", "postgres", "bigquery"],
  },
  {
    id: "json-to-insert",
    name: "JSON → SQL INSERT",
    category: "convert",
    keywords: ["json", "insert", "sql"],
  },
  {
    id: "cron-parser",
    name: "Cron Expression Parser",
    category: "inspect",
    keywords: ["cron", "schedule", "airflow"],
  },
  {
    id: "jwt-debugger",
    name: "JWT Debugger",
    category: "inspect",
    keywords: ["jwt", "token", "auth"],
  },
  {
    id: "connection-string-parser",
    name: "Connection String Parser",
    category: "inspect",
    keywords: ["postgres", "mysql", "snowflake", "redis", "kafka"],
  },
  {
    id: "timestamp-converter",
    name: "Unix Timestamp / Timezone",
    category: "convert",
    keywords: ["timestamp", "unix", "iso8601", "timezone"],
  },
  {
    id: "regex-tester",
    name: "Regex Tester",
    category: "inspect",
    keywords: ["regex", "pattern", "replace"],
  },
  {
    id: "uuid-generator",
    name: "UUID Generator",
    category: "generate",
    keywords: ["uuid", "v4", "v7", "guid"],
  },
  {
    id: "base64",
    name: "Base64 Encode / Decode",
    category: "encode",
    keywords: ["base64", "encode", "decode"],
  },
  {
    id: "url-encode",
    name: "URL Encode / Decode",
    category: "encode",
    keywords: ["url", "encode", "decode", "uri"],
  },
  {
    id: "text-diff",
    name: "Text Diff Checker",
    category: "inspect",
    keywords: ["diff", "compare", "text"],
  },
  {
    id: "jsonl-inspector",
    name: "JSONL Inspector",
    category: "inspect",
    keywords: ["jsonl", "ndjson", "lines"],
  },
  {
    id: "parquet-inspector",
    name: "Parquet Inspector",
    category: "inspect",
    keywords: ["parquet", "schema", "row group", "metadata", "polars"],
  },
  {
    id: "parquet-row-group-pruner",
    name: "Parquet Row Group Pruner",
    category: "inspect",
    keywords: ["parquet", "row group", "predicate", "pruning", "pushdown", "statistics"],
  },
  {
    id: "parquet-query",
    name: "Parquet Query",
    category: "inspect",
    keywords: ["parquet", "query", "filter", "select", "sql", "where", "export"],
  },
  {
    id: "parquet-schema-evolution",
    name: "Parquet Schema Evolution",
    category: "inspect",
    keywords: ["parquet", "schema", "evolution", "compatibility", "diff", "migration"],
  },
  {
    id: "parquet-data-profiler",
    name: "Parquet Data Profiler",
    category: "inspect",
    keywords: ["parquet", "profile", "statistics", "distribution", "nulls", "distinct"],
  },
  {
    id: "avro-file-inspector",
    name: "Avro File Inspector",
    category: "inspect",
    keywords: ["avro", "schema", "records", "apache"],
  },
  {
    id: "csv-to-parquet",
    name: "CSV → Parquet",
    category: "convert",
    keywords: ["csv", "parquet", "convert", "polars"],
  },
  {
    id: "parquet-to-csv",
    name: "Parquet → CSV",
    category: "convert",
    keywords: ["parquet", "csv", "export"],
  },
  {
    id: "merge-csvs-to-parquet",
    name: "Merge CSVs → Parquet",
    category: "convert",
    keywords: ["merge", "csv", "parquet", "partition"],
  },
  {
    id: "parquet-to-json",
    name: "Parquet → JSON",
    category: "convert",
    keywords: ["parquet", "json", "export", "debug", "api"],
  },
  {
    id: "parquet-file-repair",
    name: "Parquet File Repair",
    category: "convert",
    keywords: ["parquet", "repair", "corrupt", "recover", "salvage", "damaged"],
  },
  {
    id: "avro-schema-validator",
    name: "Avro Schema Validator",
    category: "inspect",
    keywords: ["avro", "schema", "validate", "apache"],
  },
  {
    id: "test-data-generator",
    name: "Test Data Generator",
    category: "generate",
    keywords: ["mock", "fake", "test", "data", "sample"],
  },
  {
    id: "mock-sql-data",
    name: "Mock SQL Data",
    category: "generate",
    keywords: ["mock", "sql", "insert", "create table", "fake data"],
  },
  {
    id: "hash-generator",
    name: "Hash Generator",
    category: "generate",
    keywords: ["hash", "md5", "sha256", "sha512", "digest"],
  },
  {
    id: "csv-to-ddl",
    name: "CSV → CREATE TABLE",
    category: "convert",
    keywords: ["csv", "ddl", "schema", "create table", "infer"],
  },
  {
    id: "dbt-yaml-validator",
    name: "dbt YAML Validator",
    category: "format",
    keywords: ["dbt", "yaml", "schema", "models", "validate"],
  },
  {
    id: "json-schema-validator",
    name: "JSON Schema Validator",
    category: "format",
    keywords: ["json", "schema", "validate", "ajv", "draft"],
  },
  {
    id: "data-type-inspector",
    name: "Data Type Inspector",
    category: "inspect",
    keywords: ["detect", "type", "uuid", "ip", "base64", "hex", "jwt"],
  },
  {
    id: "sql-query-explainer",
    name: "SQL Query Explainer",
    category: "inspect",
    keywords: ["sql", "explain", "ast", "parse", "tables", "joins", "cte"],
  },
];

export function getToolById(id: string): ToolDefinition | undefined {
  return TOOLS.find((tool) => tool.id === id);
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
