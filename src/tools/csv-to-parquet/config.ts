export const DEFAULT_COMPRESSION = "snappy" as const;

export const COMPRESSION_OPTIONS = [
  { value: "snappy", label: "Snappy" },
  { value: "gzip", label: "Gzip" },
  { value: "zstd", label: "Zstd" },
  { value: "none", label: "None" },
] as const;

export const READ_DELIMITER_OPTIONS = [
  { value: "auto", label: "Auto-detect" },
  { value: "comma", label: "Comma ," },
  { value: "semicolon", label: "Semicolon ;" },
  { value: "tab", label: "Tab" },
  { value: "pipe", label: "Pipe |" },
] as const;
