export const INSERT_DIALECTS = [
  { value: "postgresql", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
  { value: "sqlite", label: "SQLite" },
] as const;

export type InsertDialect = (typeof INSERT_DIALECTS)[number]["value"];

export interface InsertOptions {
  dialect: InsertDialect;
  tableName: string;
}

export const DEFAULT_INSERT_OPTIONS: InsertOptions = {
  dialect: "postgresql",
  tableName: "my_table",
};

export const SAMPLE_INSERT_JSON = `[
  {"id": 1, "status": "pending", "amount": 12.5},
  {"id": 2, "status": "shipped", "amount": 8.0}
]`;
