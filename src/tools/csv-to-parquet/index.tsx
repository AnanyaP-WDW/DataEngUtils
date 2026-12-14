import { useCallback, useEffect, useRef, useState } from "react";
import { FileToolResult } from "../../components/FileToolResult";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { SchemaTable } from "../../components/SchemaTable";
import { ToolError } from "../../components/ToolError";
import {
  csvToParquet,
  engineErrorMessage,
  previewCsvSchema,
  type CsvReadDelimiter,
  type FieldInfo,
  type ParquetCompression,
} from "../../lib/engine";
import { downloadBlob, outputNameFor } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  COMPRESSION_OPTIONS,
  DEFAULT_COMPRESSION,
  READ_DELIMITER_OPTIONS,
} from "./config";

interface Conversion {
  bytes: Uint8Array;
  outputName: string;
  rowCount: number;
  columnCount: number;
  inputSizeBytes: number;
}

export function CsvToParquetTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [compression, setCompression] = useState<ParquetCompression>(DEFAULT_COMPRESSION);
  const [delimiter, setDelimiter] = useState<CsvReadDelimiter>("auto");
  const [skipRows, setSkipRows] = useState(0);
  const [schema, setSchema] = useState<FieldInfo[]>([]);
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingSampleRun = useRef(false);

  const handleSampleLoaded = useCallback(() => {
    pendingSampleRun.current = true;
  }, []);

  useEffect(() => {
    setSchema([]);
    setConversion(null);
    setError(null);
    const runSample = pendingSampleRun.current;
    pendingSampleRun.current = false;
    if (!files[0] || !runSample) {
      setBusy(false);
      return;
    }

    let stale = false;
    const file = files[0].file;
    setHasHeader(true);
    setDelimiter("auto");
    setSkipRows(0);
    void (async () => {
      setBusy(true);
      try {
        const preview = await previewCsvSchema(file, true, "auto", 0);
        if (!stale) setSchema(preview.fields);
      } catch (previewError) {
        if (!stale) setError(engineErrorMessage(previewError, "Schema preview failed"));
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files]);

  const previewSchema = useCallback(async () => {
    if (!files[0]) return;
    setBusy(true);
    setError(null);
    try {
      const preview = await previewCsvSchema(files[0].file, hasHeader, delimiter, skipRows);
      setSchema(preview.fields);
    } catch (previewError) {
      setError(engineErrorMessage(previewError, "Schema preview failed"));
    } finally {
      setBusy(false);
    }
  }, [delimiter, files, hasHeader, skipRows]);

  const convert = useCallback(async () => {
    if (!files[0]) return;
    setBusy(true);
    setError(null);
    try {
      const outputName = outputNameFor(files[0].file.name, "parquet");
      const output = await csvToParquet(files[0].file, {
        hasHeader,
        compression,
        delimiter,
        skipRows,
      });
      downloadBlob(output.bytes, outputName);
      setConversion({
        bytes: output.bytes,
        outputName,
        rowCount: output.row_count,
        columnCount: output.column_count,
        inputSizeBytes: files[0].file.size,
      });
    } catch (convertError) {
      setError(engineErrorMessage(convertError, "Conversion failed"));
    } finally {
      setBusy(false);
    }
  }, [compression, delimiter, files, hasHeader, skipRows]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">CSV → Parquet</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Convert CSV to Parquet, in your browser.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".csv", ".tsv", ".txt"]}
        label="Drop CSV or browse"
        sample={SAMPLES.salesCsv}
        onSampleLoaded={handleSampleLoaded}
        autoLoadSample={autoLoadSample}
      />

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
          disabled={!files[0] || busy}
          onClick={() => void previewSchema()}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          Preview Schema
        </button>
        <button
          type="button"
          disabled={!files[0] || busy}
          onClick={() => void convert()}
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {busy ? "Working..." : "Convert and Download"}
        </button>
      </div>

      {error && <ToolError error={{ message: error }} />}
      {schema.length > 0 && <SchemaTable fields={schema} />}
      {conversion && (
        <FileToolResult
          outputName={conversion.outputName}
          rowCount={conversion.rowCount}
          columnCount={conversion.columnCount}
          inputSizeBytes={conversion.inputSizeBytes}
          outputSizeBytes={conversion.bytes.length}
          onDownload={() => downloadBlob(conversion.bytes, conversion.outputName)}
        />
      )}
    </div>
  );
}
