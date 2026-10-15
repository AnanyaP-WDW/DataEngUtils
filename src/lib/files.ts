/**
 * Browser file helpers: path/size formatting, File reads, and downloads.
 * The pure path helpers previously lived in `lib/tauri.ts`.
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
}
