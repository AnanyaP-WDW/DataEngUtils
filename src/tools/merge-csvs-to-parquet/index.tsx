import { useCallback, useEffect, useRef, useState } from "react";
import { FileToolResult } from "../../components/FileToolResult";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  mergeCsvsToParquet,
  validateMergeSchemas,
  type CsvReadDelimiter,
  type MergeProgress,
  type ParquetCompression,
  type SchemaMode,
  type SchemaValidationResult,
} from "../../lib/engine";
import { downloadBlob, fileName, formatBytes } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  COMPRESSION_OPTIONS,
  DEFAULT_COMPRESSION,
  DEFAULT_SCHEMA_MODE,
  READ_DELIMITER_OPTIONS,
  SCHEMA_MODE_OPTIONS,
} from "./config";

interface Conversion {
  bytes: Uint8Array;
  outputName: string;
  rowCount: number;
  columnCount: number;
}

function defaultMergedName(files: SelectedFile[]): string {
  if (files.length === 0) return "merged.parquet";
  const first = fileName(files[0].file.name).replace(/\.[^.]+$/, "");
  const base = first.replace(/_\d+$/, "");
  return `${base || first}_merged.parquet`;
}

export function MergeCsvsToParquetTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [compression, setCompression] = useState<ParquetCompression>(DEFAULT_COMPRESSION);
  const [schemaMode, setSchemaMode] = useState<SchemaMode>(DEFAULT_SCHEMA_MODE);
  const [delimiter, setDelimiter] = useState<CsvReadDelimiter>("auto");
  const [skipRows, setSkipRows] = useState(0);
  const [validation, setValidation] = useState<SchemaValidationResult | null>(null);
  const [progress, setProgress] = useState<MergeProgress | null>(null);
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingSampleRun = useRef(false);

  const handleSampleLoaded = useCallback(() => {
    pendingSampleRun.current = true;
  }, []);

  useEffect(() => {
    setValidation(null);
    setConversion(null);
    setError(null);
    setProgress(null);
    const runSample = pendingSampleRun.current;
    pendingSampleRun.current = false;
    if (files.length === 0 || !runSample) {
      setBusy(false);
      return;
    }

    let stale = false;
    const rawFiles = files.map((entry) => entry.file);
    setHasHeader(true);
    setDelimiter("auto");
    setSkipRows(0);
    void (async () => {
      setBusy(true);
      try {
        const report = await validateMergeSchemas(rawFiles, {
          hasHeader: true,
          delimiter: "auto",
          skipRows: 0,
        });
        if (!stale) setValidation(report);
      } catch (validationError) {
        if (!stale) {
          setError(engineErrorMessage(validationError, "Schema validation failed"));
        }
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files]);

  const validateSchemas = useCallback(async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const report = await validateMergeSchemas(
        files.map((file) => file.file),
        { hasHeader, delimiter, skipRows },
      );
      setValidation(report);
    } catch (validationError) {
      setError(engineErrorMessage(validationError, "Schema validation failed"));
    } finally {
      setBusy(false);
    }
  }, [delimiter, files, hasHeader, skipRows]);

  const merge = useCallback(async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      const outputName = defaultMergedName(files);
      const output = await mergeCsvsToParquet(
        files.map((file) => file.file),
        { hasHeader, compression, schemaMode, delimiter, skipRows },
        setProgress,
      );
      downloadBlob(output.bytes, outputName);
      setConversion({
        bytes: output.bytes,
        outputName,
        rowCount: output.row_count,
        columnCount: output.column_count,
      });
    } catch (mergeError) {
      setError(engineErrorMessage(mergeError, "Merge failed"));
    } finally {
      setBusy(false);
    }
  }, [compression, delimiter, files, hasHeader, schemaMode, skipRows]);

  const totalInputBytes = files.reduce((sum, entry) => sum + entry.file.size, 0);
  const progressPercent =
    progress && progress.files_total > 0
      ? Math.round((progress.files_done / progress.files_total) * 100)
      : 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Merge CSVs → Parquet
        </h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Merge CSV files into one Parquet file.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".csv", ".tsv", ".txt"]}
        multiple
        label="Drop CSV files in order or browse"
        sample={SAMPLES.mergeCsvs}
        onSampleLoaded={handleSampleLoaded}
        autoLoadSample={autoLoadSample}
      />

      <fieldset className="space-y-2 text-sm text-[var(--text-secondary)]">
        <legend className="font-medium text-[var(--text-primary)]">Schema strategy</legend>
        {SCHEMA_MODE_OPTIONS.map((option) => (
          <label key={option.value} className="flex items-center gap-2">
            <input
              type="radio"
              name="schema-mode"
              value={option.value}
              checked={schemaMode === option.value}
              onChange={() => setSchemaMode(option.value as SchemaMode)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(event) => setHasHeader(event.target.checked)}
          />
          Has header row
        </label>
        <label className="flex items-center gap-2">
          Compression
          <select
            value={compression}
            onChange={(event) =>
              setCompression(event.target.value as ParquetCompression)
            }
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            {COMPRESSION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Delimiter
          <select
            value={delimiter}
            onChange={(event) => setDelimiter(event.target.value as CsvReadDelimiter)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            {READ_DELIMITER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Skip leading rows
          <input
            type="number"
            min={0}
            value={skipRows}
            onChange={(event) =>
              setSkipRows(Math.max(0, Number(event.target.value) || 0))
            }
            className="w-20 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={files.length === 0 || busy}
          onClick={() => void validateSchemas()}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          Validate Schemas First
        </button>
        <button
          type="button"
          disabled={files.length === 0 || busy}
          onClick={() => void merge()}
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {busy ? "Saving..." : "Merge and Download"}
        </button>
      </div>

      {progress && busy && (
        <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
          <div className="flex justify-between text-xs text-[var(--text-muted)]">
            <span>
              {progress.files_done}/{progress.files_total} files
            </span>
            <span>{formatBytes(progress.bytes_read)} read</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-input)]">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {progress.current_file}
          </p>
        </div>
      )}

      {error && <ToolError error={{ message: error }} />}

      {validation && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm">
          <p
            className={
              validation.valid
                ? "text-[var(--success)]"
                : "text-[var(--text-primary)]"
            }
          >
            {validation.valid
              ? "All schemas match — ready to merge in strict mode."
              : "Schema differences detected:"}
          </p>
          {!validation.valid && validation.diffs.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
              {validation.diffs.slice(0, 12).map((diff) => (
                <li key={`${diff.file}-${diff.column}-${diff.issue}`}>
                  {fileName(diff.file)} · {diff.column} · {diff.issue}
                  {diff.expected_type ? ` (expected ${diff.expected_type})` : ""}
                  {diff.actual_type ? ` (found ${diff.actual_type})` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {conversion && (
        <FileToolResult
          outputName={conversion.outputName}
          rowCount={conversion.rowCount}
          columnCount={conversion.columnCount}
          inputSizeBytes={totalInputBytes}
          outputSizeBytes={conversion.bytes.length}
          inputLabel="Total input"
          onDownload={() => downloadBlob(conversion.bytes, conversion.outputName)}
        />
      )}
    </div>
  );
}
