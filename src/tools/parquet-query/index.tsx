import { useCallback, useEffect, useMemo, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { FilterBuilder } from "../../components/FilterBuilder";
import { SchemaTable } from "../../components/SchemaTable";
import { ToolError } from "../../components/ToolError";
import { useToolLock } from "../../hooks/useToolLock";
import {
  engineErrorMessage,
  exportQuery,
  previewParquetSchema,
  queryParquet,
  type FieldInfo,
  type Query,
  type QueryResult,
} from "../../lib/engine";
import {
  buildFilter,
  type FilterCondition,
  type FilterMode,
} from "../../lib/filter";
import { downloadBlob, outputNameFor } from "../../lib/files";
import type { ToolComponentProps } from "../../lib/tool-types";

const LIMIT_OPTIONS = [
  { value: "all", label: "All rows" },
  { value: "100", label: "First 100" },
  { value: "1000", label: "First 1,000" },
  { value: "10000", label: "First 10,000" },
];

type ExportFormat = "csv" | "parquet" | "json";

export function ParquetQueryTool(_props: ToolComponentProps) {
  const { requireUnlock } = useToolLock("parquet-query");
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<Set<string>>(new Set());
  const [conditions, setConditions] = useState<FilterCondition[]>([
    { column: "", op: "eq", value: "" },
  ]);
  const [mode, setMode] = useState<FilterMode>("and");
  const [limit, setLimit] = useState("all");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  useEffect(() => {
    setFields([]);
    setSelectedColumns(new Set());
    setResult(null);
    setError(null);
    if (!files[0]) return;

    void (async () => {
      try {
        const preview = await previewParquetSchema(files[0].file);
        setFields(preview.fields);
        setSelectedColumns(new Set(preview.fields.map((field) => field.name)));
        setConditions([
          { column: preview.fields[0]?.name ?? "", op: "eq", value: "" },
        ]);
      } catch (previewError) {
        setError(engineErrorMessage(previewError, "Schema preview failed"));
      }
    })();
  }, [files]);

  const toggleColumn = useCallback((name: string) => {
    setSelectedColumns((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const selectedColumnList = useMemo(
    () =>
      fields.filter((field) => selectedColumns.has(field.name)).map((field) => field.name),
    [fields, selectedColumns],
  );

  const currentQuery = useCallback(
    (): Query => ({
      select: selectedColumnList,
      filter: buildFilter(conditions, mode, fields),
      offset: null,
      limit: limit === "all" ? null : Number(limit),
    }),
    [conditions, fields, limit, mode, selectedColumnList],
  );

  const run = useCallback(async () => {
    if (!files[0]) return;
    if (selectedColumnList.length === 0) {
      setError("Select at least one column.");
      setResult(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setResult(await queryParquet(files[0].file, currentQuery()));
    } catch (queryError) {
      setError(engineErrorMessage(queryError, "Query failed"));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }, [currentQuery, files, selectedColumnList]);

  const exportAs = useCallback(
    async (format: ExportFormat) => {
      if (!files[0]) return;
      setExporting(format);
      setError(null);
      try {
        const output = await exportQuery(files[0].file, currentQuery(), format);
        downloadBlob(output.bytes, outputNameFor(files[0].file.name, format));
      } catch (exportError) {
        setError(engineErrorMessage(exportError, "Export failed"));
      } finally {
        setExporting(null);
      }
    },
    [currentQuery, files],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Parquet Query</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Select columns, filter rows, and export — all in your browser.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".parquet"]}
        label="Drop Parquet or browse"
        guardInteract={requireUnlock}
      />

      {fields.length > 0 && (
        <>
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Columns</h3>
            <SchemaTable
              fields={fields}
              selectedColumns={selectedColumns}
              onToggleColumn={toggleColumn}
            />
          </section>

          <FilterBuilder
            fields={fields}
            conditions={conditions}
            mode={mode}
            onConditionsChange={setConditions}
            onModeChange={setMode}
            disabled={busy}
          />

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              Limit
              <select
                aria-label="Row limit"
                value={limit}
                onChange={(event) => setLimit(event.target.value)}
                className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
              >
                {LIMIT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={busy || selectedColumnList.length === 0}
              onClick={() => void run()}
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {busy ? "Running..." : "Run query"}
            </button>
          </div>
        </>
      )}

      {error && <ToolError error={{ message: error }} />}

      {result && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--text-secondary)]">
              Showing {result.rows.length.toLocaleString()} of{" "}
              {result.returned_rows.toLocaleString()} rows ·{" "}
              {result.matched_rows.toLocaleString()} matched of{" "}
              {result.total_rows.toLocaleString()} total
            </p>
            <div className="flex flex-wrap gap-2">
              {(["csv", "parquet", "json"] as ExportFormat[]).map((format) => (
                <button
                  key={format}
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => void exportAs(format)}
                  className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  {exporting === format ? "Exporting..." : `Export ${format.toUpperCase()}`}
                </button>
              ))}
            </div>
          </div>

          {result.rows.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No rows match the filter.</p>
          ) : (
            <div
              tabIndex={0}
              className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--border)]"
            >
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    {result.columns.map((column) => (
                      <th key={column} className="border-b border-[var(--border)] px-3 py-2 font-semibold">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-t border-[var(--border)]">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="max-w-80 truncate px-3 py-2 font-mono">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
