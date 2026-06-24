export const SQL_DIALECTS = [
  { value: "sql", label: "Standard" },
  { value: "postgresql", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
  { value: "bigquery", label: "BigQuery" },
  { value: "snowflake", label: "Snowflake" },
  { value: "redshift", label: "Redshift" },
  { value: "spark", label: "Spark SQL" },
  { value: "tsql", label: "T-SQL" },
  { value: "duckdb", label: "DuckDB" },
] as const;

export const KEYWORD_CASES = [
  { value: "upper", label: "UPPERCASE" },
  { value: "lower", label: "lowercase" },
  { value: "preserve", label: "Preserve" },
] as const;

export const INDENT_OPTIONS = [
  { value: "2", label: "2 spaces" },
  { value: "4", label: "4 spaces" },
  { value: "tab", label: "Tab" },
] as const;

export type SqlDialect = (typeof SQL_DIALECTS)[number]["value"];
export type KeywordCase = (typeof KEYWORD_CASES)[number]["value"];
export type IndentOption = (typeof INDENT_OPTIONS)[number]["value"];

export interface SqlFormatterOptions {
  dialect: SqlDialect;
  keywordCase: KeywordCase;
  indent: IndentOption;
  dbtMode: boolean;
  addSemicolon: boolean;
}

export const DEFAULT_SQL_OPTIONS: SqlFormatterOptions = {
  dialect: "postgresql",
  keywordCase: "upper",
  indent: "4",
  dbtMode: false,
  addSemicolon: false,
};
