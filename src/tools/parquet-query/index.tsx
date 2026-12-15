import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { FilterBuilder } from "../../components/FilterBuilder";
import { ResultsTable } from "../../components/ResultsTable";
import { SchemaTable } from "../../components/SchemaTable";
import { Busy } from "../../components/Spinner";
import { ToolError } from "../../components/ToolError";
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
  filterConditionsError,
  type FilterCondition,
  type FilterMode,
} from "../../lib/filter";
import { downloadBlob, outputNameFor } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

const LIMIT_OPTIONS = [
  { value: "all", label: "All rows" },
  { value: "100", label: "First 100" },
  { value: "1000", label: "First 1,000" },
  { value: "10000", label: "First 10,000" },
];

const PREVIEW_LIMIT = 100;

type ExportFormat = "csv" | "parquet" | "json";

export function ParquetQueryTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<Set<string>>(new Set());
  const [conditions, setConditions] = useState<FilterCondition[]>([
    { column: "", op: "eq", value: "" },
  ]);
  const [mode, setMode] = useState<FilterMode>("and");
  const [limit, setLimit] = useState("all");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const cancelled = useRef(false);
  const pendingSampleRun = useRef(false);

  const handleSampleLoaded = useCallback(() => {
    pendingSampleRun.current = true;
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelled.current = true;
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setFields([]);
    setSelectedColumns(new Set());
    setResult(null);
    setIsPreview(false);
    setError(null);
    const runSample = pendingSampleRun.current;
    pendingSampleRun.current = false;
    if (!files[0]) {
      setBusy(false);
      return;
    }

    let stale = false;
    const file = files[0].file;
    void (async () => {
      try {
        const preview = await previewParquetSchema(file);
        if (stale) return;
        const allColumns = preview.fields.map((field) => field.name);
        const initialConditions: FilterCondition[] =
          runSample && preview.fields.some((field) => field.name === "amount_usd")
            ? [{ column: "amount_usd", op: "gt", value: "200" }]
            : [{ column: preview.fields[0]?.name ?? "", op: "eq", value: "" }];
        setFields(preview.fields);
        setSelectedColumns(new Set(allColumns));
        setMode("and");
        setLimit("all");
        setConditions(initialConditions);

        if (runSample && allColumns.length > 0) {
          setBusy(true);
          try {
            const next = await queryParquet(file, {
              select: allColumns,
              filter: buildFilter(initialConditions, "and", preview.fields),
              offset: null,
              limit: null,
            });
            if (!stale) {
              setResult(next);
              setIsPreview(false);
            }
          } catch (queryError) {
            if (!stale) setError(engineErrorMessage(queryError, "Query failed"));
          } finally {
            if (!stale) setBusy(false);
          }
        }
      } catch (previewError) {
        if (!stale) setError(engineErrorMessage(previewError, "Schema preview failed"));
      }
    })();

    return () => {
      stale = true;
    };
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

  useEffect(() => {
    setResult(null);
    setIsPreview(false);
  }, [conditions, limit, mode, selectedColumnList]);

  const run = useCallback(
    async (preview: boolean) => {
      if (!files[0]) return;
      if (selectedColumnList.length === 0) {
        setError("Select at least one column.");
        setResult(null);
        setIsPreview(false);
        return;
      }
      const problem = filterConditionsError(conditions, fields);
      if (problem) {
        setError(problem);
        setResult(null);
        setIsPreview(false);
        return;
      }
      const query = preview
        ? { ...currentQuery(), limit: PREVIEW_LIMIT }
        : currentQuery();
      setBusy(true);
      setError(null);
      cancelled.current = false;
      try {
        const next = await queryParquet(files[0].file, query);
        if (cancelled.current) return;
        setResult(next);
        setIsPreview(preview);
      } catch (queryError) {
        if (cancelled.current) return;
        setError(engineErrorMessage(queryError, preview ? "Preview failed" : "Query failed"));
        setResult(null);
        setIsPreview(false);
      } finally {
        setBusy(false);
      }
    },
    [conditions, currentQuery, fields, files, selectedColumnList],
  );

  const exportAs = useCallback(
    async (format: ExportFormat) => {
      if (!files[0]) return;
      const problem = filterConditionsError(conditions, fields);
      if (problem) {
        setError(problem);
        return;
      }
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
    [conditions, currentQuery, fields, files],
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
        sample={SAMPLES.ordersParquet}
        onSampleLoaded={handleSampleLoaded}
        autoLoadSample={autoLoadSample}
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
              onClick={() => void run(true)}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              Preview first {PREVIEW_LIMIT}
            </button>
            <button
              type="button"
              disabled={busy || selectedColumnList.length === 0}
              onClick={() => void run(false)}
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {busy ? "Running..." : "Run query"}
            </button>
          </div>
        </>
      )}

      {busy && <Busy label="Running query..." />}
      {error && <ToolError error={{ message: error }} />}

      {result && (
        <div className="flex min-h-72 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--text-secondary)]">
              {isPreview && "Preview · "}
              Showing {result.rows.length.toLocaleString()} of{" "}
              {result.returned_rows.toLocaleString()} rows ·{" "}
              {result.matched_rows.toLocaleString()} matched of{" "}
              {result.total_rows.toLocaleString()} total
            </p>
            {!isPreview && (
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
            )}
          </div>

          {result.rows.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No rows match the filter.</p>
          ) : (
            <ResultsTable
              columns={result.columns}
              rows={result.rows}
              ariaLabel={isPreview ? "Preview of filtered rows" : "Query results"}
            />
          )}
        </div>
      )}
    </div>
  );
}
