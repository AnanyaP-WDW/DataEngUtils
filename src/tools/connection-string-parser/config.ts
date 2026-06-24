export const CONNECTION_DIALECTS = [
  "postgresql",
  "mysql",
  "redshift",
  "snowflake",
  "bigquery",
  "mongodb",
  "kafka",
  "redis",
  "clickhouse",
  "databricks",
] as const;

export type ConnectionDialect = (typeof CONNECTION_DIALECTS)[number];

export interface ConnectionFields {
  dialect: ConnectionDialect;
  host: string;
  port: string;
  database: string;
  user: string;
  password: string;
  ssl: string;
  extras: Record<string, string>;
  raw: string;
}

export const SAMPLE_CONNECTION =
  "postgresql://analytics:secret@db.example.com:5432/warehouse?sslmode=require";
