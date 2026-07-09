import yaml from "js-yaml";
import type { ToolErrorInfo } from "../../lib/tool-types";

interface DbtColumn {
  name?: string;
  description?: string;
  data_tests?: unknown[];
  tests?: unknown[];
  meta?: Record<string, unknown>;
}

interface DbtModel {
  name?: string;
  description?: string;
  columns?: DbtColumn[];
  data_tests?: unknown[];
  tests?: unknown[];
  meta?: Record<string, unknown>;
}

interface DbtSchema {
  version?: number;
  models?: DbtModel[];
  sources?: unknown[];
  macros?: unknown[];
  exposures?: unknown[];
}

function validateColumn(col: unknown, idx: number, path: string, errors: string[], warnings: string[]): void {
  if (typeof col !== "object" || col === null) {
    errors.push(`${path}[${idx}]: column must be an object`);
    return;
  }
  const c = col as DbtColumn;
  if (!c.name || typeof c.name !== "string") {
    errors.push(`${path}[${idx}]: column missing "name"`);
  }
  if (c.tests && c.data_tests) {
    warnings.push(`${path}[${idx}]: both "tests" and "data_tests" present — use "data_tests" (dbt >= 1.6)`);
  }
  const testList = c.data_tests ?? c.tests;
  if (testList && !Array.isArray(testList)) {
    errors.push(`${path}[${idx}]: tests must be an array`);
  }
}

function validateModel(model: unknown, idx: number, errors: string[], warnings: string[]): void {
  if (typeof model !== "object" || model === null) {
    errors.push(`models[${idx}]: model must be an object`);
    return;
  }
  const m = model as DbtModel;
  const path = `models[${idx}]`;
  if (!m.name || typeof m.name !== "string") {
    errors.push(`${path}: model missing "name"`);
  }
  if (m.tests && m.data_tests) {
    warnings.push(`${path}: both "tests" and "data_tests" present — use "data_tests" (dbt >= 1.6)`);
  }
  if (m.columns) {
    if (!Array.isArray(m.columns)) {
      errors.push(`${path}: "columns" must be an array`);
    } else {
      for (let i = 0; i < m.columns.length; i++) {
        validateColumn(m.columns[i], i, `${path}.columns`, errors, warnings);
      }
    }
  }
}

export function validateDbtYaml(input: string): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  let parsed: unknown;
  try {
    parsed = yaml.load(trimmed);
  } catch (e) {
    return { error: { message: e instanceof Error ? e.message : "Invalid YAML." } };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { error: { message: "dbt schema YAML must be a mapping (object)." } };
  }

  const schema = parsed as DbtSchema;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(schema.models) && !Array.isArray(schema.sources) && !Array.isArray(schema.macros)) {
    errors.push('Schema must contain at least one of: "models", "sources", "macros"');
  }

  if (schema.models) {
    if (!Array.isArray(schema.models)) {
      errors.push('"models" must be an array');
    } else {
      for (let i = 0; i < schema.models.length; i++) {
        validateModel(schema.models[i], i, errors, warnings);
      }
    }
  }

  if (errors.length > 0) {
    return { error: { message: errors.join("\n") } };
  }

  const lines: string[] = ["✅ Valid dbt schema YAML"];
  if (schema.version) lines.push(`Version: ${schema.version}`);

  if (schema.models && Array.isArray(schema.models)) {
    lines.push(`Models: ${schema.models.length}`);
    for (const m of schema.models) {
      const colCount = m.columns?.length ?? 0;
      const testCount = m.columns?.reduce((acc, c) => acc + (c.data_tests ?? c.tests ?? []).length, 0) ?? 0;
      lines.push(`  └─ ${m.name} (${colCount} columns, ${testCount} tests)`);
    }
  }
  if (schema.sources && Array.isArray(schema.sources)) {
    lines.push(`Sources: ${schema.sources.length}`);
  }
  if (schema.macros && Array.isArray(schema.macros)) {
    lines.push(`Macros: ${schema.macros.length}`);
  }

  if (warnings.length > 0) {
    lines.push("");
    lines.push(`⚠ ${warnings.length} warning(s):`);
    lines.push(...warnings.map((w) => `  ${w}`));
  }

  return { output: lines.join("\n") };
}
