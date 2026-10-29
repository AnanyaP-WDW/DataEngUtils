import { lazy, type ComponentType } from "react";
import type { ToolComponentProps } from "./tool-types";

/**
 * Each tool is loaded on demand, so opening the app ships only the shell plus
 * the tools actually used. This keeps heavy dependencies (node-sql-parser,
 * sql-formatter, cron parsers, ...) out of the initial bundle.
 */
function lazyTool(
  loader: () => Promise<Record<string, ComponentType<ToolComponentProps>>>,
  exportName: string,
): ComponentType<ToolComponentProps> {
  return lazy(() =>
    loader().then((module) => ({ default: module[exportName] })),
  );
}

export const TOOL_COMPONENTS: Record<string, ComponentType<ToolComponentProps>> = {
  "sql-formatter": lazyTool(() => import("../tools/sql-formatter"), "SqlFormatterTool"),
  "json-formatter": lazyTool(() => import("../tools/json-formatter"), "JsonFormatterTool"),
  "yaml-json": lazyTool(() => import("../tools/yaml-json"), "YamlJsonTool"),
  "json-to-ddl": lazyTool(() => import("../tools/json-to-ddl"), "JsonToDdlTool"),
  "json-to-insert": lazyTool(() => import("../tools/json-to-insert"), "JsonToInsertTool"),
  "cron-parser": lazyTool(() => import("../tools/cron-parser"), "CronParserTool"),
  "jwt-debugger": lazyTool(() => import("../tools/jwt-debugger"), "JwtDebuggerTool"),
  "connection-string-parser": lazyTool(
    () => import("../tools/connection-string-parser"),
    "ConnectionStringParserTool",
  ),
  "timestamp-converter": lazyTool(
    () => import("../tools/timestamp-converter"),
    "TimestampConverterTool",
  ),
  "regex-tester": lazyTool(() => import("../tools/regex-tester"), "RegexTesterTool"),
  "uuid-generator": lazyTool(() => import("../tools/uuid-generator"), "UuidGeneratorTool"),
  base64: lazyTool(() => import("../tools/base64"), "Base64Tool"),
  "url-encode": lazyTool(() => import("../tools/url-encode"), "UrlEncodeTool"),
  "text-diff": lazyTool(() => import("../tools/text-diff"), "TextDiffTool"),
  "jsonl-inspector": lazyTool(() => import("../tools/jsonl-inspector"), "JsonlInspectorTool"),
  "parquet-inspector": lazyTool(
    () => import("../tools/parquet-inspector"),
    "ParquetInspectorTool",
  ),
  "parquet-row-group-pruner": lazyTool(
    () => import("../tools/parquet-row-group-pruner"),
    "ParquetRowGroupPrunerTool",
  ),
  "parquet-query": lazyTool(
    () => import("../tools/parquet-query"),
    "ParquetQueryTool",
  ),
  "parquet-schema-evolution": lazyTool(
    () => import("../tools/parquet-schema-evolution"),
    "ParquetSchemaEvolutionTool",
  ),
  "parquet-data-profiler": lazyTool(
    () => import("../tools/parquet-data-profiler"),
    "ParquetDataProfilerTool",
  ),
  "avro-file-inspector": lazyTool(
    () => import("../tools/avro-file-inspector"),
    "AvroFileInspectorTool",
  ),
  "csv-to-parquet": lazyTool(() => import("../tools/csv-to-parquet"), "CsvToParquetTool"),
  "parquet-to-csv": lazyTool(() => import("../tools/parquet-to-csv"), "ParquetToCsvTool"),
  "merge-csvs-to-parquet": lazyTool(
    () => import("../tools/merge-csvs-to-parquet"),
    "MergeCsvsToParquetTool",
  ),
  "parquet-to-json": lazyTool(
    () => import("../tools/parquet-to-json"),
    "ParquetToJsonTool",
  ),
  "parquet-file-repair": lazyTool(
    () => import("../tools/parquet-file-repair"),
    "ParquetFileRepairTool",
  ),
  "avro-schema-validator": lazyTool(
    () => import("../tools/avro-schema-validator"),
    "AvroSchemaValidatorTool",
  ),
  "test-data-generator": lazyTool(
    () => import("../tools/test-data-generator"),
    "TestDataGeneratorTool",
  ),
  "mock-sql-data": lazyTool(() => import("../tools/mock-sql-data"), "MockSqlDataTool"),
  "hash-generator": lazyTool(() => import("../tools/hash-generator"), "HashGeneratorTool"),
  "csv-to-ddl": lazyTool(() => import("../tools/csv-to-ddl"), "CsvToDdlTool"),
  "dbt-yaml-validator": lazyTool(
    () => import("../tools/dbt-yaml-validator"),
    "DbtYamlValidatorTool",
  ),
  "json-schema-validator": lazyTool(
    () => import("../tools/json-schema-validator"),
    "JsonSchemaValidatorTool",
  ),
  "data-type-inspector": lazyTool(
    () => import("../tools/data-type-inspector"),
    "DataTypeInspectorTool",
  ),
  "sql-query-explainer": lazyTool(
    () => import("../tools/sql-query-explainer"),
    "SqlQueryExplainerTool",
  ),
};

export function getToolComponent(toolId: string) {
  return TOOL_COMPONENTS[toolId];
}
