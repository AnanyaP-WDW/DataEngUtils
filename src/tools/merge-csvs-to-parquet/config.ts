export {
  COMPRESSION_OPTIONS,
  DEFAULT_COMPRESSION,
  READ_DELIMITER_OPTIONS,
} from "../csv-to-parquet/config";

export const DEFAULT_SCHEMA_MODE = "permissive" as const;

export const SCHEMA_MODE_OPTIONS = [
  { value: "strict", label: "Strict — identical columns required" },
  { value: "permissive", label: "Permissive — union columns, fill missing with null" },
] as const;
