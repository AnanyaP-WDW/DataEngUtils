/**
 * Typed client for the WASM engine. It runs the engine in a module Web Worker
 * so parsing/conversion never blocks the UI, transfers files as raw bytes, and
 * streams merge progress back through a per-request callback.
 */
import { readFileBytes } from "./files";
import { track } from "./telemetry";

export interface FieldInfo {
  name: string;
  dtype: string;
  nullable: boolean;
}

export interface FileSchemaPreview {
  path: string;
  fields: FieldInfo[];
}

export interface PreviewTable {
  columns: string[];
  rows: string[][];
}

export interface KeyValueInfo {
  key: string;
  value: string | null;
}

export interface ParquetRowGroupInfo {
  index: number;
  row_count: number;
  compressed_size_bytes: number;
  uncompressed_size_bytes: number;
}

export interface ParquetColumnStats {
  name: string;
  null_count: number | null;
  min: string | null;
  max: string | null;
  compression: string[];
}

export interface ParquetInspectResult {
  path: string;
  file_size_bytes: number;
  row_count: number;
  row_group_count: number;
  created_by: string | null;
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

export interface ColumnDiff {
  file: string;
  column: string;
  issue: string;
  expected_type: string | null;
  actual_type: string | null;
}

export interface SchemaValidationResult {
  valid: boolean;
  files: FileSchemaPreview[];
  diffs: ColumnDiff[];
}

export interface ConversionResult {
  bytes: Uint8Array;
  row_count: number;
  column_count: number;
}

export interface MergeProgress {
  files_done: number;
  files_total: number;
  bytes_read: number;
  current_file: string;
}

export type ParquetCompression = "snappy" | "gzip" | "zstd" | "none";
export type SchemaMode = "strict" | "permissive";
export type CsvDelimiter = "comma" | "tab" | "pipe" | "semicolon";
export type CsvReadDelimiter = "auto" | CsvDelimiter;
export type JsonMode = "schema" | "schema_preview" | "rows";

export type Op = "eq" | "ne" | "lt" | "le" | "gt" | "ge";

export type Literal =
  | { kind: "int"; value: number }
  | { kind: "int_string"; value: string }
  | { kind: "float"; value: number }
  | { kind: "str"; value: string }
  | { kind: "bool"; value: boolean }
  | { kind: "null" };

export type Filter =
  | { type: "and"; filters: Filter[] }
  | { type: "or"; filters: Filter[] }
  | { type: "not"; filter: Filter }
  | { type: "cmp"; column: string; op: Op; value: Literal }
  | { type: "in"; column: string; values: Literal[] }
  | { type: "is_null"; column: string; negated: boolean };

export interface Query {
  select: string[];
  filter: Filter | null;
  offset: number | null;
  limit: number | null;
}

export interface QueryResult {
  columns: string[];
  rows: string[][];
  matched_rows: number;
  returned_rows: number;
  total_rows: number;
}

export interface FilterColumnStat {
  name: string;
  min: string | null;
  max: string | null;
  null_count: number | null;
}

export interface RowGroupPrune {
  index: number;
  row_count: number;
  can_match: boolean;
  reason: string;
  columns: FilterColumnStat[];
}

export interface PruneResult {
  row_groups: RowGroupPrune[];
  pruned: number;
  scanned: number;
  has_statistics: boolean;
}

export type SchemaEvolutionMode = "backward" | "forward" | "none";

export interface FieldChange {
  name: string;
  from: string;
  to: string;
}

export interface NullableChange {
  name: string;
  from: boolean;
  to: boolean;
}

export interface SchemaDiff {
  mode: string;
  added: FieldInfo[];
  removed: FieldInfo[];
  retyped: FieldChange[];
  nullable_changed: NullableChange[];
  compatible: boolean;
  reasons: string[];
}

export interface ValueCount {
  value: string;
  count: number;
}

export interface Histogram {
  min: number;
  max: number;
  bins: number[];
}

export interface ColumnProfile {
  name: string;
  dtype: string;
  count: number;
  null_count: number;
  null_percent: number;
  distinct: number | null;
  distinct_capped: boolean;
  min: string | null;
  max: string | null;
  mean: number | null;
  stddev: number | null;
  histogram: Histogram | null;
  top_values: ValueCount[] | null;
  supported: boolean;
}

export interface ProfileResult {
  columns: ColumnProfile[];
  total_rows: number;
  sampled_rows: number;
  sampled: boolean;
}

export type RepairPolicy = "skip" | "stop";

export interface RepairResult {
  bytes: Uint8Array | null;
  policy: string;
  groupsTotal: number;
  groupsRead: number;
  groupsFailed: number;
  rowsRecovered: number;
  rowsLost: number;
}

export interface EngineError {
  code: string;
  message: string;
}

interface WorkerRequest {
  id: number;
  op: string;
  payload: Record<string, unknown>;
}

type WorkerResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: EngineError }
  | { id: number; progress: MergeProgress };

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
  onProgress?: (progress: MergeProgress) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function failAllPending(message: string): void {
  const error: EngineError = { code: "engine-worker", message };
  for (const entry of pending.values()) entry.reject(error);
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;
  const next = new Worker(
    new URL("../workers/engine.worker.ts", import.meta.url),
    { type: "module" },
  );
  worker = next;

  next.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    const entry = pending.get(message.id);
    if (!entry) return;
    if ("progress" in message) {
      entry.onProgress?.(message.progress);
      return;
    }
    pending.delete(message.id);
    if (message.ok) entry.resolve(message.result);
    else entry.reject(message.error);
  };

  // Without these, a worker crash (or unreadable result) leaves every pending
  // promise unresolved and the tool spinning forever.
  next.onerror = (event) => {
    failAllPending(
      event.message || "The file engine crashed. Reload the page to retry.",
    );
    next.terminate();
    if (worker === next) worker = null;
  };
  next.onmessageerror = () => {
    failAllPending("The file engine returned an unreadable result.");
  };

  return next;
}

function engineErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "unknown";
}

function call<T>(
  op: string,
  payload: Record<string, unknown>,
  transfer: Transferable[] = [],
  onProgress?: (progress: MergeProgress) => void,
): Promise<T> {
  const id = nextId++;
  const started = performance.now();
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject, onProgress });
    const request: WorkerRequest = { id, op, payload };
    getWorker().postMessage(request, transfer);
  }).then(
    (result) => {
      track("Engine Run", { op, ms: Math.round(performance.now() - started) });
      return result;
    },
    (error: unknown) => {
      track("Engine Error", { op, code: engineErrorCode(error) });
      throw error;
    },
  );
}

export function engineErrorMessage(error: unknown, fallback = "Operation failed"): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  if (typeof error === "string" && error) return error;
  return fallback;
}

export async function inspectParquet(file: File): Promise<ParquetInspectResult> {
  const bytes = await readFileBytes(file);
  return call("inspectParquet", { name: file.name, bytes }, [bytes.buffer]);
}

export async function previewParquetSchema(file: File): Promise<FileSchemaPreview> {
  const bytes = await readFileBytes(file);
  return call("parquetSchema", { name: file.name, bytes }, [bytes.buffer]);
}

export async function inspectAvro(file: File): Promise<AvroInspectResult> {
  const bytes = await readFileBytes(file);
  return call("inspectAvro", { name: file.name, bytes }, [bytes.buffer]);
}

export async function previewCsvSchema(
  file: File,
  hasHeader: boolean,
  delimiter: CsvReadDelimiter,
  skipRows: number,
): Promise<FileSchemaPreview> {
  const bytes = await readFileBytes(file);
  return call(
    "csvSchema",
    {
      name: file.name,
      bytes,
      hasHeader,
      delimiter: delimiter === "auto" ? null : delimiter,
      skipRows,
    },
    [bytes.buffer],
  );
}

export async function csvToParquet(
  file: File,
  options: {
    hasHeader: boolean;
    compression: ParquetCompression;
    delimiter: CsvReadDelimiter;
    skipRows: number;
  },
): Promise<ConversionResult> {
  const bytes = await readFileBytes(file);
  return call(
    "csvToParquet",
    {
      bytes,
      hasHeader: options.hasHeader,
      compression: options.compression,
      delimiter: options.delimiter === "auto" ? null : options.delimiter,
      skipRows: options.skipRows,
    },
    [bytes.buffer],
  );
}

export async function parquetToCsv(
  file: File,
  options: {
    selectColumns: string[];
    rowLimit: number | null;
    delimiter: CsvDelimiter;
  },
): Promise<ConversionResult> {
  const bytes = await readFileBytes(file);
  return call(
    "parquetToCsv",
    {
      bytes,
      selectColumns: options.selectColumns,
      rowLimit: options.rowLimit,
      delimiter: options.delimiter,
    },
    [bytes.buffer],
  );
}

export async function validateMergeSchemas(
  files: File[],
  options: { hasHeader: boolean; delimiter: CsvReadDelimiter; skipRows: number },
): Promise<SchemaValidationResult> {
  const buffers = await Promise.all(files.map(readFileBytes));
  return call(
    "validateMergeSchemas",
    {
      names: files.map((file) => file.name),
      files: buffers,
      hasHeader: options.hasHeader,
      delimiter: options.delimiter === "auto" ? null : options.delimiter,
      skipRows: options.skipRows,
    },
    buffers.map((buffer) => buffer.buffer),
  );
}

export async function mergeCsvsToParquet(
  files: File[],
  options: {
    hasHeader: boolean;
    compression: ParquetCompression;
    schemaMode: SchemaMode;
    delimiter: CsvReadDelimiter;
    skipRows: number;
  },
  onProgress?: (progress: MergeProgress) => void,
): Promise<ConversionResult> {
  const buffers = await Promise.all(files.map(readFileBytes));
  return call(
    "mergeCsvs",
    {
      names: files.map((file) => file.name),
      files: buffers,
      hasHeader: options.hasHeader,
      compression: options.compression,
      schemaMode: options.schemaMode,
      delimiter: options.delimiter === "auto" ? null : options.delimiter,
      skipRows: options.skipRows,
    },
    buffers.map((buffer) => buffer.buffer),
    onProgress,
  );
}

export async function queryParquet(file: File, query: Query): Promise<QueryResult> {
  const bytes = await readFileBytes(file);
  return call("queryParquet", { name: file.name, bytes, query }, [bytes.buffer]);
}

export async function exportQuery(
  file: File,
  query: Query,
  format: "csv" | "parquet" | "json",
): Promise<ConversionResult> {
  const bytes = await readFileBytes(file);
  return call("exportQuery", { bytes, query, format }, [bytes.buffer]);
}

export async function pruneRowGroups(file: File, filter: Filter): Promise<PruneResult> {
  const bytes = await readFileBytes(file);
  return call("pruneRowGroups", { bytes, filter }, [bytes.buffer]);
}

export async function parquetToJson(file: File, mode: JsonMode): Promise<ConversionResult> {
  const bytes = await readFileBytes(file);
  return call("parquetToJson", { bytes, mode }, [bytes.buffer]);
}

export async function compareParquetSchemas(
  a: File,
  b: File,
  mode: SchemaEvolutionMode,
): Promise<SchemaDiff> {
  const [aBytes, bBytes] = await Promise.all([readFileBytes(a), readFileBytes(b)]);
  return call("compareSchemas", { a: aBytes, b: bBytes, mode }, [
    aBytes.buffer,
    bBytes.buffer,
  ]);
}

export async function profileParquet(file: File, sampleCap = 0): Promise<ProfileResult> {
  const bytes = await readFileBytes(file);
  return call("profileParquet", { bytes, sampleCap }, [bytes.buffer]);
}

export async function repairParquet(file: File, policy: RepairPolicy): Promise<RepairResult> {
  const bytes = await readFileBytes(file);
  return call("repairParquet", { bytes, policy }, [bytes.buffer]);
}
