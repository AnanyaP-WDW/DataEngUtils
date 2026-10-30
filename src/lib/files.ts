/**
 * Browser file helpers: path/size formatting, File reads, downloads, and the
 * in-memory size guard used by the file tools.
 */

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

export const WARN_SIZE_BYTES = 512 * 1024 * 1024;
export const MAX_SIZE_BYTES = 1.5 * 1024 * 1024 * 1024;

/**
 * The engine copies input into wasm and holds decoded batches, so the cap that
 * matters is the sum across files, not each file alone.
 */
export const MAX_TOTAL_BYTES = MAX_SIZE_BYTES;

export type SizeCheck = "ok" | "warn" | "refuse";

/**
 * ponytail: 512 MB warns and 1.5 GB is refused because the engine loads the
 * whole file into memory and wasm32 has a hard memory ceiling. The upgrade path
 * is row-group streaming, which would lift this.
 */
export function checkFileSize(bytes: number): SizeCheck {
  if (bytes > MAX_SIZE_BYTES) return "refuse";
  if (bytes > WARN_SIZE_BYTES) return "warn";
  return "ok";
}

export function fileKey(file: {
  name: string;
  size: number;
  lastModified: number;
}): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export interface FileSelection<T> {
  kept: T[];
  refused: T[];
  warned: T[];
  overTotal: T[];
}

/**
 * Apply the per-file and total-size guards, keep input order, and drop
 * duplicates (the same file dropped twice is one source).
 */
export function selectFiles<T extends { name: string; size: number; lastModified: number }>(
  existing: T[],
  incoming: T[],
  multiple: boolean,
  limit = MAX_TOTAL_BYTES,
): FileSelection<T> {
  const candidates = multiple ? [...existing, ...incoming] : incoming;
  const seen = new Set<string>();
  const kept: T[] = [];
  const refused: T[] = [];
  const warned: T[] = [];
  const overTotal: T[] = [];
  let total = 0;

  for (const file of candidates) {
    const key = fileKey(file);
    if (seen.has(key)) continue;
    seen.add(key);

    if (checkFileSize(file.size) === "refuse") {
      refused.push(file);
      continue;
    }
    if (total + file.size > limit) {
      overTotal.push(file);
      continue;
    }

    total += file.size;
    kept.push(file);
    if (checkFileSize(file.size) === "warn") warned.push(file);
  }

  return multiple
    ? { kept, refused, warned, overTotal }
    : { kept: kept.slice(0, 1), refused, warned, overTotal };
}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export function outputNameFor(inputName: string, extension: string): string {
  return swapExtension(inputName, extension);
}

/** Trigger a browser download of the given bytes. Works in Chrome and Firefox. */
export function downloadBlob(bytes: Uint8Array, name: string): void {
  const blob = new Blob([bytes as BlobPart], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  // Cookieless Plausible event; sends only the event name, never the filename.
  window.plausible?.("File Exported");
}
