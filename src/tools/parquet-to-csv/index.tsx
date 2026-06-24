import { useCallback, useEffect, useMemo, useState } from "react";
import { FileToolResult } from "../../components/FileToolResult";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { SchemaTable } from "../../components/SchemaTable";
import { ToolError } from "../../components/ToolError";
import { useToolLock } from "../../hooks/useToolLock";
import { formatInvokeError } from "../../lib/dev-log";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  parquetToCsv,
  previewParquetSchema,
  promptSavePath,
  showInFinder,
  swapExtension,
  type ConversionResult,
  type CsvDelimiter,
  type FieldInfo,
} from "../../lib/tauri";
import { DEFAULT_DELIMITER, DELIMITER_OPTIONS, ROW_LIMIT_OPTIONS } from "./config";

export function ParquetToCsvTool(_props: ToolComponentProps) {
  const { requireUnlock } = useToolLock("parquet-to-csv");
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [schema, setSchema] = useState<FieldInfo[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<Set<string>>(new Set());
  const [rowLimit, setRowLimit] = useState<string>("all");
  const [delimiter, setDelimiter] = useState<CsvDelimiter>(DEFAULT_DELIMITER);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setResult(null);
    setError(null);
    if (!files[0]) {
      setSchema([]);
      setSelectedColumns(new Set());
      return;
    }

    void (async () => {
      try {
        const preview = await previewParquetSchema(files[0].path);
        setSchema(preview.fields);
        setSelectedColumns(new Set(preview.fields.map((field) => field.name)));
      } catch (previewError) {
        setError(formatInvokeError(previewError, "Schema preview failed"));
      }
    })();
  }, [files]);

  const toggleColumn = useCallback((name: string) => {
    setSelectedColumns((current) => {
      const next = new Set(current);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  }, []);

  const selectedColumnList = useMemo(
    () => schema.filter((field) => selectedColumns.has(field.name)).map((field) => field.name),
    [schema, selectedColumns],
  );

  const convert = useCallback(async () => {
    if (!files[0]) return;
    const outputPath = await promptSavePath({
      title: "Save CSV file",
      defaultPath: swapExtension(files[0].path, "csv"),
      extension: "csv",
      filterName: "CSV",
    });
    if (!outputPath) return;

    setBusy(true);
    setError(null);
    try {
      const output = await parquetToCsv({
        inputPath: files[0].path,
        outputPath,
        selectColumns: selectedColumnList,
        rowLimit: rowLimit === "all" ? null : Number(rowLimit),
        delimiter,
      });
      setResult(output);
    } catch (convertError) {
      setError(formatInvokeError(convertError, "Conversion failed"));
    } finally {
      setBusy(false);
    }
  }, [delimiter, files, rowLimit, selectedColumnList]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Parquet → CSV</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Export Parquet to CSV with column and row options.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".parquet"]}
        label="Drop Parquet or browse"
        guardInteract={requireUnlock}
      />

      {schema.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Schema preview</h3>
          <SchemaTable
            fields={schema}
            selectedColumns={selectedColumns}
            onToggleColumn={toggleColumn}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
        <label className="flex items-center gap-2">
          Row limit
          <select
            value={rowLimit}
            onChange={(event) => setRowLimit(event.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            {ROW_LIMIT_OPTIONS.map((option) => (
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
            onChange={(event) => setDelimiter(event.target.value as CsvDelimiter)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            {DELIMITER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div>
        <button
          type="button"
          disabled={!files[0] || busy || selectedColumnList.length === 0}
          onClick={() => void convert()}
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {busy ? "Saving..." : "Convert and Save"}
        </button>
      </div>

      {error && <ToolError error={{ message: error }} />}
      <FileToolResult
        result={result}
        onShowInFinder={(path) => void showInFinder(path)}
      />
    </div>
  );
}
