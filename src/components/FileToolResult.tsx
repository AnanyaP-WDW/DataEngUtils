import type { ReactNode } from "react";
import { compressionRatio, formatBytes } from "../lib/files";
import { WatermarkBanner } from "./WatermarkBanner";

interface FileToolResultProps {
  outputName: string;
  rowCount: number;
  columnCount: number;
  inputSizeBytes: number;
  outputSizeBytes: number;
  onDownload: () => void;
  inputLabel?: string;
  extraActions?: ReactNode;
}

export function FileToolResult({
  outputName,
  rowCount,
  columnCount,
  inputSizeBytes,
  outputSizeBytes,
  onDownload,
  inputLabel = "Input",
  extraActions,
}: FileToolResultProps) {
  return (
    <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
      <WatermarkBanner />
      <div className="flex items-start gap-2 text-sm text-[var(--success)]">
        <span aria-hidden="true">✅</span>
        <div>
          <p className="font-medium">{outputName} downloaded</p>
          <p className="mt-1 text-[var(--text-secondary)]">
            Rows: {rowCount.toLocaleString()} | Columns: {columnCount} | {inputLabel}:{" "}
            {formatBytes(inputSizeBytes)} → Output: {formatBytes(outputSizeBytes)} (
            {compressionRatio(inputSizeBytes, outputSizeBytes)})
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onDownload}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          Download again
        </button>
        {extraActions}
      </div>
    </div>
  );
}
