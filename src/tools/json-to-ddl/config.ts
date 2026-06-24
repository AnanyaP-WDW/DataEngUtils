export const DDL_DIALECTS = [
  { value: "postgresql", label: "PostgreSQL" },
  { value: "bigquery", label: "BigQuery" },
  { value: "snowflake", label: "Snowflake" },
  { value: "redshift", label: "Redshift" },
  { value: "athena", label: "Athena" },
  { value: "mysql", label: "MySQL" },
] as const;

export type DdlDialect = (typeof DDL_DIALECTS)[number]["value"];

export interface DdlOptions {
  dialect: DdlDialect;
  tableName: string;
  addAuditColumns: boolean;
  notNullRequired: boolean;
}

export const DEFAULT_DDL_OPTIONS: DdlOptions = {
  dialect: "postgresql",
  tableName: "my_table",
  addAuditColumns: false,
  notNullRequired: false,
};

export const SAMPLE_JSON = `[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "status": "pending",
    "amount": 42.5,
    "created_at": "2024-01-15T10:30:00Z"
  }
]`;
