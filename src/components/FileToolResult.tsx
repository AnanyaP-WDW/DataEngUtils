import type { ReactNode } from "react";
import type { ConversionResult } from "../lib/tauri";
import { compressionRatio, fileName, formatBytes } from "../lib/tauri";
import { WatermarkBanner } from "./WatermarkBanner";

interface FileToolResultProps {
  result: ConversionResult | null;
  inputLabel?: string;
  onShowInFinder?: (path: string) => void;
  extraActions?: ReactNode;
}

export function FileToolResult({
  result,
  inputLabel = "Input",
  onShowInFinder,
  extraActions,
}: FileToolResultProps) {
  if (!result) return null;

  return (
    <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
      <WatermarkBanner />
      <div className="flex items-start gap-2 text-sm text-[var(--success)]">
        <span aria-hidden="true">✅</span>
        <div>
          <p className="font-medium">{fileName(result.output_path)} created</p>
          <p className="mt-1 text-[var(--text-secondary)]">
            Rows: {result.row_count.toLocaleString()} | Columns: {result.column_count}{" "}
            | {inputLabel}: {formatBytes(result.input_size_bytes)} → Output:{" "}
            {formatBytes(result.output_size_bytes)} (
            {compressionRatio(result.input_size_bytes, result.output_size_bytes)})
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {onShowInFinder && (
          <button
            type="button"
            onClick={() => onShowInFinder(result.output_path)}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            Show in Finder
          </button>
        )}
        {extraActions}
      </div>
    </div>
  );
}
