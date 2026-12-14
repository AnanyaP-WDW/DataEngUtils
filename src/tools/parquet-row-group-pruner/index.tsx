import { useCallback, useEffect, useRef, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { FilterBuilder } from "../../components/FilterBuilder";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  previewParquetSchema,
  pruneRowGroups,
  type FieldInfo,
  type PruneResult,
  type RowGroupPrune,
} from "../../lib/engine";
import {
  buildFilter,
  describeFilter,
  filterConditionsError,
  type FilterCondition,
  type FilterMode,
} from "../../lib/filter";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

function StatusBadge({ group }: { group: RowGroupPrune }) {
  return group.can_match ? (
    <span className="rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
      scanned
    </span>
  ) : (
    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]">
      pruned
    </span>
  );
}

function statsText(group: RowGroupPrune): string {
  return group.columns
    .map((column) => {
      const range =
        column.min !== null || column.max !== null
          ? `${column.min ?? "…"} … ${column.max ?? "…"}`
          : "no stats";
      return `${column.name}: ${range}`;
    })
    .join("  ·  ");
}

export function ParquetRowGroupPrunerTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [conditions, setConditions] = useState<FilterCondition[]>([
    { column: "", op: "eq", value: "" },
  ]);
  const [mode, setMode] = useState<FilterMode>("and");
  const [result, setResult] = useState<PruneResult | null>(null);
  const [filterSummary, setFilterSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingSampleRun = useRef(false);

  const handleSampleLoaded = useCallback(() => {
    pendingSampleRun.current = true;
  }, []);

  useEffect(() => {
    setFields([]);
    setResult(null);
    setError(null);
    setFilterSummary(null);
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
        const initialConditions: FilterCondition[] =
          runSample && preview.fields.some((field) => field.name === "order_id")
            ? [{ column: "order_id", op: "gt", value: "1120" }]
            : [{ column: preview.fields[0]?.name ?? "", op: "eq", value: "" }];
        setFields(preview.fields);
        setMode("and");
        setConditions(initialConditions);

        if (runSample) {
          const filter = buildFilter(initialConditions, "and", preview.fields);
          if (filter) {
            setBusy(true);
            try {
              const prune = await pruneRowGroups(file, filter);
              if (!stale) {
                setResult(prune);
                setFilterSummary(describeFilter(filter));
              }
            } catch (pruneError) {
              if (!stale) setError(engineErrorMessage(pruneError, "Pruning failed"));
            } finally {
              if (!stale) setBusy(false);
            }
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

  const explain = useCallback(async () => {
    if (!files[0]) return;
    const problem = filterConditionsError(conditions, fields);
    if (problem) {
      setError(problem);
      setResult(null);
      return;
    }
    const filter = buildFilter(conditions, mode, fields);
    if (!filter) {
      setError("Add at least one filter condition.");
      setResult(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const prune = await pruneRowGroups(files[0].file, filter);
      setResult(prune);
      setFilterSummary(describeFilter(filter));
    } catch (pruneError) {
      setError(engineErrorMessage(pruneError, "Pruning failed"));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }, [conditions, fields, files, mode]);

  useEffect(() => {
    setResult(null);
    setFilterSummary(null);
  }, [conditions, mode]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Parquet Row Group Pruner
        </h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          See which row groups a filter can skip, using the file's column statistics.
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
        <FilterBuilder
          fields={fields}
          conditions={conditions}
          mode={mode}
          onConditionsChange={setConditions}
          onModeChange={setMode}
          disabled={busy}
        />
      )}

      <div>
        <button
          type="button"
          disabled={!files[0] || busy}
          onClick={() => void explain()}
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {busy ? "Analyzing..." : "Analyze filter"}
        </button>
      </div>

      {busy && <Busy label="Analyzing filter..." />}
      {error && <ToolError error={{ message: error }} />}

      {result && (
        <div className="space-y-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm">
            <p className="text-[var(--text-primary)]">
              <span className="font-semibold">
                {result.pruned} of {result.row_groups.length} row groups
              </span>{" "}
              can be skipped by{" "}
              <span className="break-words font-mono text-[var(--text-secondary)]">
                {filterSummary}
              </span>
            </p>
            {!result.has_statistics && (
              <p className="mt-1 text-xs text-[var(--warning)]">
                No statistics are available for the filtered columns — pruning is not possible.
              </p>
            )}
          </div>

          <div
            tabIndex={0}
            className="overflow-auto rounded-lg border border-[var(--border)]"
          >
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <tr>
                  <th scope="col" className="px-3 py-2">#</th>
                  <th scope="col" className="px-3 py-2">Rows</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                  <th scope="col" className="px-3 py-2">Reason</th>
                  <th scope="col" className="px-3 py-2">Stats</th>
                </tr>
              </thead>
              <tbody>
                {result.row_groups.map((group) => (
                  <tr key={group.index} className="border-t border-[var(--border)]">
                    <td className="px-3 py-2">{group.index + 1}</td>
                    <td className="px-3 py-2">{group.row_count.toLocaleString()}</td>
                    <td className="px-3 py-2">
                      <StatusBadge group={group} />
                    </td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">
                      {group.reason}
                    </td>
                    <td
                      className="max-w-96 truncate px-3 py-2 font-mono text-[var(--text-muted)]"
                      title={statsText(group)}
                    >
                      {statsText(group)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
