import { AvroFileInspectorTool } from "../tools/avro-file-inspector";
import { AvroSchemaValidatorTool } from "../tools/avro-schema-validator";
import { CsvToParquetTool } from "../tools/csv-to-parquet";
import { CsvToDdlTool } from "../tools/csv-to-ddl";
import { DataTypeInspectorTool } from "../tools/data-type-inspector";
import { DbtYamlValidatorTool } from "../tools/dbt-yaml-validator";
import { GzipTool } from "../tools/gzip";
import { HashGeneratorTool } from "../tools/hash-generator";
import { JsonSchemaValidatorTool } from "../tools/json-schema-validator";
import { MergeCsvsToParquetTool } from "../tools/merge-csvs-to-parquet";
import { MockSqlDataTool } from "../tools/mock-sql-data";
import { ParquetInspectorTool } from "../tools/parquet-inspector";
import { ParquetToCsvTool } from "../tools/parquet-to-csv";
import { SqlQueryExplainerTool } from "../tools/sql-query-explainer";
import { TestDataGeneratorTool } from "../tools/test-data-generator";
import type { ComponentType } from "react";
import { Base64Tool } from "../tools/base64";
import { ConnectionStringParserTool } from "../tools/connection-string-parser";
import { CronParserTool } from "../tools/cron-parser";
import { JsonFormatterTool } from "../tools/json-formatter";
import { JsonToDdlTool } from "../tools/json-to-ddl";
import { JsonToInsertTool } from "../tools/json-to-insert";
import { JsonlInspectorTool } from "../tools/jsonl-inspector";
import { JwtDebuggerTool } from "../tools/jwt-debugger";
import { RegexTesterTool } from "../tools/regex-tester";
import { SqlFormatterTool } from "../tools/sql-formatter";
import { TextDiffTool } from "../tools/text-diff";
import { TimestampConverterTool } from "../tools/timestamp-converter";
import { UrlEncodeTool } from "../tools/url-encode";
import { UuidGeneratorTool } from "../tools/uuid-generator";
import { YamlJsonTool } from "../tools/yaml-json";
import type { ToolComponentProps } from "./tool-types";

export const TOOL_COMPONENTS: Record<string, ComponentType<ToolComponentProps>> = {
  "sql-formatter": SqlFormatterTool,
  "json-formatter": JsonFormatterTool,
  "yaml-json": YamlJsonTool,
  "json-to-ddl": JsonToDdlTool,
  "json-to-insert": JsonToInsertTool,
  "cron-parser": CronParserTool,
  "jwt-debugger": JwtDebuggerTool,
  "connection-string-parser": ConnectionStringParserTool,
  "timestamp-converter": TimestampConverterTool,
  "regex-tester": RegexTesterTool,
  "uuid-generator": UuidGeneratorTool,
  base64: Base64Tool,
  "url-encode": UrlEncodeTool,
  "text-diff": TextDiffTool,
  "jsonl-inspector": JsonlInspectorTool,
  "parquet-inspector": ParquetInspectorTool,
  "avro-file-inspector": AvroFileInspectorTool,
  "csv-to-parquet": CsvToParquetTool,
  "parquet-to-csv": ParquetToCsvTool,
  "merge-csvs-to-parquet": MergeCsvsToParquetTool,
  "avro-schema-validator": AvroSchemaValidatorTool,
  "test-data-generator": TestDataGeneratorTool,
  "mock-sql-data": MockSqlDataTool,
  "hash-generator": HashGeneratorTool,
  gzip: GzipTool,
  "csv-to-ddl": CsvToDdlTool,
  "dbt-yaml-validator": DbtYamlValidatorTool,
  "json-schema-validator": JsonSchemaValidatorTool,
  "data-type-inspector": DataTypeInspectorTool,
  "sql-query-explainer": SqlQueryExplainerTool,
};

export function getToolComponent(toolId: string) {
  return TOOL_COMPONENTS[toolId];
}
