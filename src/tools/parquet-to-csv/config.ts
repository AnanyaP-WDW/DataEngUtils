export const DEFAULT_DELIMITER = "comma" as const;

export const DELIMITER_OPTIONS = [
  { value: "comma", label: "Comma" },
  { value: "tab", label: "Tab" },
  { value: "pipe", label: "Pipe" },
  { value: "semicolon", label: "Semicolon" },
] as const;

export const ROW_LIMIT_OPTIONS = [
  { value: "all", label: "All rows" },
  { value: "1000", label: "1,000 rows" },
  { value: "10000", label: "10,000 rows" },
  { value: "100000", label: "100,000 rows" },
] as const;
