/**
 * Engine Web Worker. Loads the WASM module once, then handles request/response
 * messages from `lib/engine.ts`. Merge progress is posted back mid-request via
 * the wasm-bindgen callback.
 */
import init, {
  compare_parquet_schemas,
  csv_schema,
  csv_to_parquet,
  export_query,
  inspect_avro,
  inspect_parquet,
  merge_csvs,
  parquet_schema,
  parquet_to_csv,
  parquet_to_json,
  profile_parquet,
  prune_row_groups,
  query_parquet,
  repair_parquet,
  validate_merge_schemas,
} from "@engine";
import wasmUrl from "../../wasm/pkg/dataengutils_engine_bg.wasm?url";

interface WorkerScope {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

interface WasmConversion {
  bytes: Uint8Array;
  rowCount: number;
  columnCount: number;
}

const scope = self as unknown as WorkerScope;

let ready: Promise<unknown> | null = null;
function ensureReady(): Promise<unknown> {
  if (!ready) {
    ready = init({ module_or_path: wasmUrl }).catch((error) => {
      // Clear cached rejection so a transient fetch/network hiccup can recover.
      ready = null;
      throw error;
    });
  }
  return ready;
}

function outputTransfers(result: unknown): Transferable[] {
  if (result && typeof result === "object" && "bytes" in result) {
    const bytes = (result as { bytes?: unknown }).bytes;
    if (
      bytes instanceof Uint8Array &&
      bytes.buffer instanceof ArrayBuffer &&
      bytes.byteOffset === 0 &&
      bytes.byteLength === bytes.buffer.byteLength
    ) {
      return [bytes.buffer];
    }
  }
  return [];
}

function normalizeConversion(value: unknown): {
  bytes: Uint8Array;
  row_count: number;
  column_count: number;
} {
  const output = value as WasmConversion;
  return {
    bytes: output.bytes,
    row_count: output.rowCount,
    column_count: output.columnCount,
  };
}

function normalizeError(error: unknown): { code: string; message: string } {
  if (error && typeof error === "object" && "message" in error) {
    const { code, message } = error as { code?: unknown; message?: unknown };
    return {
      code: typeof code === "string" ? code : "engine",
      message: typeof message === "string" ? message : String(error),
    };
  }
  return { code: "engine", message: String(error) };
}

function run(id: number, op: string, payload: Record<string, unknown>): unknown {
  switch (op) {
    case "inspectParquet": {
      const { name, bytes } = payload as { name: string; bytes: Uint8Array };
      return inspect_parquet(name, bytes);
    }
    case "parquetSchema": {
      const { name, bytes } = payload as { name: string; bytes: Uint8Array };
      return parquet_schema(name, bytes);
    }
    case "inspectAvro": {
      const { name, bytes } = payload as { name: string; bytes: Uint8Array };
      return inspect_avro(name, bytes);
    }
    case "csvSchema": {
      const { name, bytes, hasHeader, delimiter, skipRows } = payload as {
        name: string;
        bytes: Uint8Array;
        hasHeader: boolean;
        delimiter: string | null;
        skipRows: number;
      };
      return csv_schema(name, bytes, hasHeader, delimiter, skipRows);
    }
    case "parquetToCsv": {
      const { bytes, selectColumns, rowLimit, delimiter } = payload as {
        bytes: Uint8Array;
        selectColumns: string[];
        rowLimit: number | null;
        delimiter: string;
      };
      return normalizeConversion(
        parquet_to_csv(bytes, selectColumns, rowLimit, delimiter),
      );
    }
    case "csvToParquet": {
      const { bytes, hasHeader, delimiter, skipRows, compression } = payload as {
        bytes: Uint8Array;
        hasHeader: boolean;
        delimiter: string | null;
        skipRows: number;
        compression: string;
      };
      return normalizeConversion(
        csv_to_parquet(bytes, hasHeader, delimiter, skipRows, compression),
      );
    }
    case "validateMergeSchemas": {
      const { names, files, hasHeader, delimiter, skipRows } = payload as {
        names: string[];
        files: Uint8Array[];
        hasHeader: boolean;
        delimiter: string | null;
        skipRows: number;
      };
      return validate_merge_schemas(names, files, hasHeader, delimiter, skipRows);
    }
    case "mergeCsvs": {
      const { names, files, hasHeader, delimiter, skipRows, compression, schemaMode } =
        payload as {
          names: string[];
          files: Uint8Array[];
          hasHeader: boolean;
          delimiter: string | null;
          skipRows: number;
          compression: string;
          schemaMode: string;
        };
      const onProgress = (done: number, total: number, bytesRead: number, current: string) => {
        scope.postMessage({
          id,
          progress: {
            files_done: done,
            files_total: total,
            bytes_read: bytesRead,
            current_file: current,
          },
        });
      };
      return normalizeConversion(
        merge_csvs(
          names,
          files,
          schemaMode,
          hasHeader,
          delimiter,
          skipRows,
          compression,
          onProgress,
        ),
      );
    }
    case "queryParquet": {
      const { name, bytes, query } = payload as {
        name: string;
        bytes: Uint8Array;
        query: unknown;
      };
      return query_parquet(name, bytes, JSON.stringify(query));
    }
    case "exportQuery": {
      const { bytes, query, format } = payload as {
        bytes: Uint8Array;
        query: unknown;
        format: string;
      };
      return normalizeConversion(export_query(bytes, JSON.stringify(query), format));
    }
    case "pruneRowGroups": {
      const { bytes, filter } = payload as { bytes: Uint8Array; filter: unknown };
      return prune_row_groups(bytes, JSON.stringify(filter));
    }
    case "parquetToJson": {
      const { bytes, mode } = payload as { bytes: Uint8Array; mode: string };
      return normalizeConversion(parquet_to_json(bytes, mode));
    }
    case "compareSchemas": {
      const { a, b, mode } = payload as { a: Uint8Array; b: Uint8Array; mode: string };
      return compare_parquet_schemas(a, b, mode);
    }
    case "profileParquet": {
      const { bytes, sampleCap } = payload as { bytes: Uint8Array; sampleCap: number };
      return profile_parquet(bytes, sampleCap);
    }
    case "repairParquet": {
      const { bytes, policy } = payload as { bytes: Uint8Array; policy: string };
      return repair_parquet(bytes, policy);
    }
    default:
      throw { code: "engine-op", message: `Unknown operation: ${op}` };
  }
}

scope.onmessage = async (event: MessageEvent) => {
  const { id, op, payload } = event.data as {
    id: number;
    op: string;
    payload: Record<string, unknown>;
  };
  try {
    await ensureReady();
    const result = run(id, op, payload);
    scope.postMessage({ id, ok: true, result }, outputTransfers(result));
  } catch (error) {
    scope.postMessage({ id, ok: false, error: normalizeError(error) });
  }
};
