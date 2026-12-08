/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_BUILD_SHA?: string;
  readonly VITE_PLAUSIBLE_DOMAIN?: string;
  readonly VITE_PLAUSIBLE_SCRIPT_URL?: string;
  readonly VITE_PLAUSIBLE_API_URL?: string;
}

declare module "@engine" {
  export function inspect_parquet(name: string, bytes: Uint8Array): unknown;
  export function parquet_schema(name: string, bytes: Uint8Array): unknown;
  export function inspect_avro(name: string, bytes: Uint8Array): unknown;
  export function csv_schema(
    name: string,
    bytes: Uint8Array,
    hasHeader: boolean,
    delimiter: string | null,
    skipRows: number,
  ): unknown;
  export function csv_to_parquet(
    bytes: Uint8Array,
    hasHeader: boolean,
    delimiter: string | null,
    skipRows: number,
    compression: string,
  ): unknown;
  export function parquet_to_csv(
    bytes: Uint8Array,
    selectColumns: string[],
    rowLimit: number | null,
    delimiter: string,
  ): unknown;
  export function validate_merge_schemas(
    names: string[],
    files: Uint8Array[],
    hasHeader: boolean,
    delimiter: string | null,
    skipRows: number,
  ): unknown;
  export function merge_csvs(
    names: string[],
    files: Uint8Array[],
    mode: string,
    hasHeader: boolean,
    delimiter: string | null,
    skipRows: number,
    compression: string,
    onProgress?: (done: number, total: number, bytesRead: number, current: string) => void,
  ): unknown;
  export function query_parquet(name: string, bytes: Uint8Array, queryJson: string): unknown;
  export function export_query(bytes: Uint8Array, queryJson: string, format: string): unknown;
  export function prune_row_groups(bytes: Uint8Array, filterJson: string): unknown;
  export function parquet_to_json(bytes: Uint8Array, mode: string): unknown;
  export function compare_parquet_schemas(
    a: Uint8Array,
    b: Uint8Array,
    mode: string,
  ): unknown;
  export function profile_parquet(bytes: Uint8Array, sampleCap: number): unknown;
  export function repair_parquet(bytes: Uint8Array, policy: string): unknown;

  const init: (input?: {
    module_or_path: string | URL | Request | Response | BufferSource | WebAssembly.Module;
  }) => Promise<unknown>;
  export default init;
}
