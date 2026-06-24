export type UuidVersion = "v1" | "v4" | "v7";

export const UUID_VERSIONS: { value: UuidVersion; label: string }[] = [
  { value: "v4", label: "UUID v4" },
  { value: "v1", label: "UUID v1" },
  { value: "v7", label: "UUID v7" },
];

export const DEFAULT_UUID_VERSION: UuidVersion = "v4";
export const DEFAULT_UUID_COUNT = 5;
