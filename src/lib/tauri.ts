import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { devLog, devLogError, formatInvokeError } from "./dev-log";

/**
 * Wraps `invoke()` with dev-only start / success / failure logging.
 * Failures are re-thrown so callers can still handle them.
 */
async function invokeWithDevLog<T>(
  command: string,
  args: Record<string, unknown>,
  scope: string,
): Promise<T> {
  devLog(scope, `→ ${command}`, args);
  try {
    const result = await invoke<T>(command, args);
    devLog(scope, `✓ ${command}`);
    return result;
  } catch (err) {
    devLogError(scope, `✗ ${command}`, formatInvokeError(err, `${command} failed`));
    throw err;
  }
}

export interface FieldInfo {
  name: string;
  dtype: string;
  nullable: boolean;
}

export interface FileSchemaPreview {
  path: string;
  fields: FieldInfo[];
}

export interface ColumnDiff {
  file: string;
  column: string;
  issue: string;
  expected_type?: string | null;
  actual_type?: string | null;
}

export interface SchemaValidationResult {
  valid: boolean;
  files: FileSchemaPreview[];
  diffs: ColumnDiff[];
}

export interface ConversionResult {
  output_path: string;
  row_count: number;
  column_count: number;
  input_size_bytes: number;
  output_size_bytes: number;
}

export interface MergeProgressPayload {
  files_done: number;
  files_total: number;
  bytes_read: number;
  current_file: string;
}

export interface PreviewTable {
  columns: string[];
  rows: string[][];
}

export interface KeyValueInfo {
  key: string;
  value?: string | null;
}

export interface ParquetRowGroupInfo {
  index: number;
  row_count: number;
  compressed_size_bytes: number;
  uncompressed_size_bytes: number;
}

export interface ParquetColumnStats {
  name: string;
  null_count?: number | null;
  min?: string | null;
  max?: string | null;
  compression: string[];
}

export interface ParquetInspectResult {
  path: string;
  file_size_bytes: number;
  row_count: number;
  row_group_count: number;
  created_by?: string | null;
  key_value_metadata: KeyValueInfo[];
  fields: FieldInfo[];
  row_groups: ParquetRowGroupInfo[];
  column_stats: ParquetColumnStats[];
  preview: PreviewTable;
}

export interface AvroInspectResult {
  path: string;
  file_size_bytes: number;
  record_count: number;
  schema_json: string;
  fields: FieldInfo[];
  user_metadata: KeyValueInfo[];
  preview: PreviewTable;
}

export type ParquetCompression = "snappy" | "gzip" | "zstd" | "none";
export type SchemaMode = "strict" | "permissive";
export type CsvDelimiter = "comma" | "tab" | "pipe" | "semicolon";
export type CsvReadDelimiter = "auto" | CsvDelimiter;

export function previewCsvSchema(
  filePath: string,
  hasHeader: boolean,
  delimiter: CsvReadDelimiter = "auto",
  skipRows = 0,
): Promise<FileSchemaPreview> {
  return invokeWithDevLog<FileSchemaPreview>(
    "preview_csv_schema",
    { filePath, hasHeader, delimiter, skipRows },
    "preview_csv_schema",
  );
}

export function previewParquetSchema(filePath: string): Promise<FileSchemaPreview> {
  return invokeWithDevLog<FileSchemaPreview>(
    "preview_parquet_schema",
    { filePath },
    "preview_parquet_schema",
  );
}

export function inspectParquet(filePath: string): Promise<ParquetInspectResult> {
  return invokeWithDevLog<ParquetInspectResult>(
    "inspect_parquet",
    { filePath },
    "inspect_parquet",
  );
}

export function inspectAvro(filePath: string): Promise<AvroInspectResult> {
  return invokeWithDevLog<AvroInspectResult>(
    "inspect_avro",
    { filePath },
    "inspect_avro",
  );
}

export function validateMergeSchemas(
  inputPaths: string[],
  hasHeader: boolean,
  delimiter: CsvReadDelimiter = "auto",
  skipRows = 0,
): Promise<SchemaValidationResult> {
  return invokeWithDevLog<SchemaValidationResult>(
    "validate_merge_schemas",
    { inputPaths, hasHeader, delimiter, skipRows },
    "validate_merge_schemas",
  );
}

export function csvToParquet(options: {
  inputPath: string;
  outputPath?: string;
  hasHeader: boolean;
  compression: ParquetCompression;
  delimiter?: CsvReadDelimiter;
  skipRows?: number;
}): Promise<ConversionResult> {
  return invokeWithDevLog<ConversionResult>(
    "csv_to_parquet",
    {
      inputPath: options.inputPath,
      outputPath: options.outputPath ?? null,
      hasHeader: options.hasHeader,
      compression: options.compression,
      delimiter: options.delimiter ?? "auto",
      skipRows: options.skipRows ?? 0,
    },
    "csv_to_parquet",
  );
}

export function parquetToCsv(options: {
  inputPath: string;
  outputPath?: string;
  selectColumns: string[];
  rowLimit?: number | null;
  delimiter: CsvDelimiter;
}): Promise<ConversionResult> {
  const delimiterMap: Record<CsvDelimiter, string> = {
    comma: ",",
    tab: "\t",
    pipe: "|",
    semicolon: ";",
  };

  return invokeWithDevLog<ConversionResult>(
    "parquet_to_csv",
    {
      inputPath: options.inputPath,
      outputPath: options.outputPath ?? null,
      selectColumns: options.selectColumns,
      rowLimit: options.rowLimit ?? null,
      delimiter: delimiterMap[options.delimiter],
    },
    "parquet_to_csv",
  );
}

export function mergeCsvsToParquet(options: {
  inputPaths: string[];
  outputPath: string;
  hasHeader: boolean;
  compression: ParquetCompression;
  schemaMode: SchemaMode;
  delimiter?: CsvReadDelimiter;
  skipRows?: number;
}): Promise<ConversionResult> {
  return invokeWithDevLog<ConversionResult>(
    "merge_csvs_to_parquet",
    {
      inputPaths: options.inputPaths,
      outputPath: options.outputPath,
      hasHeader: options.hasHeader,
      compression: options.compression,
      schemaMode: options.schemaMode,
      delimiter: options.delimiter ?? "auto",
      skipRows: options.skipRows ?? 0,
    },
    "merge_csvs_to_parquet",
  );
}

export function onMergeProgress(
  handler: (payload: MergeProgressPayload) => void,
): Promise<UnlistenFn> {
  return listen<MergeProgressPayload>("merge_progress", (event) => {
    handler(event.payload);
  });
}

export async function showInFinder(filePath: string): Promise<void> {
  const { Command } = await import("@tauri-apps/plugin-shell");
  await Command.create("reveal-in-finder", ["-R", filePath]).execute();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function swapExtension(path: string, extension: string): string {
  const normalized = path.replace(/\\/g, "/");
  const lastSlash = normalized.lastIndexOf("/");
  const directory = lastSlash >= 0 ? normalized.slice(0, lastSlash + 1) : "";
  const filename = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
  const dot = filename.lastIndexOf(".");
  const stem = dot >= 0 ? filename.slice(0, dot) : filename;
  return `${directory}${stem}.${extension}`;
}

export function fileName(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  return normalized.slice(normalized.lastIndexOf("/") + 1);
}

export function compressionRatio(inputBytes: number, outputBytes: number): string {
  if (inputBytes <= 0) return "";
  const diff = ((inputBytes - outputBytes) / inputBytes) * 100;
  const rounded = Math.round(Math.abs(diff));
  if (diff > 0) return `${rounded}% smaller`;
  if (diff < 0) return `${rounded}% larger`;
  return "same size";
}

export interface PromptSavePathOptions {
  title?: string;
  defaultPath: string;
  extension: string;
  filterName?: string;
}

/** Opens the native Save dialog. Returns null if the user cancels. */
export async function promptSavePath(
  options: PromptSavePathOptions,
): Promise<string | null> {
  const { title = "Save", defaultPath, extension, filterName } = options;
  devLog("save-dialog", "open", { defaultPath, extension });

  const selected = await save({
    title,
    defaultPath,
    filters: [{ name: filterName ?? extension.toUpperCase(), extensions: [extension] }],
  });

  if (!selected) {
    devLog("save-dialog", "cancelled");
    return null;
  }

  const normalized = selected.replace(/\\/g, "/");
  const ext = extension.toLowerCase();
  const withExtension = normalized.toLowerCase().endsWith(`.${ext}`)
    ? selected
    : `${selected}.${extension}`;

  devLog("save-dialog", "selected", { path: withExtension });
  return withExtension;
}
