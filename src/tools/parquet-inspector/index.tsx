import { useCallback, useEffect, useMemo, useState } from "react";
import { FileToolResult } from "../../components/FileToolResult";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { SchemaTable } from "../../components/SchemaTable";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  inspectParquet,
  parquetToCsv,
  type ParquetInspectResult,
  type PreviewTable as PreviewTableData,
} from "../../lib/engine";
import type { ToolComponentProps } from "../../lib/tool-types";
import { downloadBlob, outputNameFor } from "../../lib/files";
import { formatBytes } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";

interface Conversion {
  bytes: Uint8Array;
  outputName: string;
  rowCount: number;
  columnCount: number;
}

function PreviewTable({ table }: { table: PreviewTableData }) {
  if (table.columns.length === 0) return null;

  return (
    <div className="overflow-auto rounded-lg border border-[var(--border)]">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 bg-[var(--bg-elevated)] text-[var(--text-muted)]">
          <tr>
            {table.columns.map((column) => (
              <th key={column} className="border-b border-[var(--border)] px-3 py-2 font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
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
  );
}

export function ParquetInspectorTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [inspection, setInspection] = useState<ParquetInspectResult | null>(null);
  const [conversion, setConversion] = useState<Conversion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInspection(null);
    setConversion(null);
    setError(null);
    if (!files[0]) {
      setBusy(false);
      return;
    }

    let stale = false;
    const file = files[0].file;
    void (async () => {
      setBusy(true);
      try {
        const next = await inspectParquet(file);
        if (!stale) setInspection(next);
      } catch (inspectError) {
        if (!stale) setError(engineErrorMessage(inspectError, "Parquet inspection failed"));
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files]);

  const compressionSummary = useMemo(() => {
    if (!inspection) return "";
    const codecs = new Set<string>();
    for (const stat of inspection.column_stats) {
      for (const codec of stat.compression) codecs.add(codec);
    }
    return Array.from(codecs).join(", ") || "Unknown";
  }, [inspection]);

  const convertToCsv = useCallback(async () => {
    if (!files[0] || !inspection) return;
    const outputName = outputNameFor(files[0].file.name, "csv");
    setBusy(true);
    setError(null);
    try {
      const output = await parquetToCsv(files[0].file, {
        selectColumns: inspection.fields.map((field) => field.name),
        rowLimit: null,
        delimiter: "comma",
      });
      downloadBlob(output.bytes, outputName);
      setConversion({
        bytes: output.bytes,
        outputName,
        rowCount: output.row_count,
        columnCount: output.column_count,
      });
    } catch (convertError) {
      setError(engineErrorMessage(convertError, "CSV export failed"));
    } finally {
      setBusy(false);
    }
  }, [files, inspection]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Parquet Inspector</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          View schema, metadata, stats, and a row preview.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".parquet"]}
        label="Drop Parquet or browse"
        sample={SAMPLES.ordersParquet}
        autoLoadSample={autoLoadSample}
      />

      {busy && <Busy label="Inspecting file..." />}
      {error && <ToolError error={{ message: error }} />}

      {inspection && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Rows</p>
              <p className="mt-1 text-lg font-semibold">{inspection.row_count.toLocaleString()}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Columns</p>
              <p className="mt-1 text-lg font-semibold">{inspection.fields.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Row groups</p>
              <p className="mt-1 text-lg font-semibold">{inspection.row_group_count}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">File size</p>
              <p className="mt-1 text-lg font-semibold">{formatBytes(inspection.file_size_bytes)}</p>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm">
            <p>
              <span className="font-medium">Compression:</span> {compressionSummary}
            </p>
            <p className="mt-1">
              <span className="font-medium">Created by:</span>{" "}
              {inspection.created_by || "Not recorded"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void convertToCsv()}
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              Convert to CSV
            </button>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Schema</h3>
            <SchemaTable fields={inspection.fields} />
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Column stats</h3>
            <div className="overflow-auto rounded-lg border border-[var(--border)]">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Column</th>
                    <th className="px-3 py-2">Nulls</th>
                    <th className="px-3 py-2">Min</th>
                    <th className="px-3 py-2">Max</th>
                    <th className="px-3 py-2">Codec</th>
                  </tr>
                </thead>
                <tbody>
                  {inspection.column_stats.map((stat) => (
                    <tr key={stat.name} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2 font-mono">{stat.name}</td>
                      <td className="px-3 py-2">{stat.null_count ?? "n/a"}</td>
                      <td className="max-w-56 truncate px-3 py-2 font-mono">{stat.min ?? "n/a"}</td>
                      <td className="max-w-56 truncate px-3 py-2 font-mono">{stat.max ?? "n/a"}</td>
                      <td className="px-3 py-2">{stat.compression.join(", ") || "n/a"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Row groups</h3>
            <div className="overflow-auto rounded-lg border border-[var(--border)]">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Rows</th>
                    <th className="px-3 py-2">Compressed</th>
                    <th className="px-3 py-2">Uncompressed</th>
                  </tr>
                </thead>
                <tbody>
                  {inspection.row_groups.map((rowGroup) => (
                    <tr key={rowGroup.index} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2">{rowGroup.index + 1}</td>
                      <td className="px-3 py-2">{rowGroup.row_count.toLocaleString()}</td>
                      <td className="px-3 py-2">{formatBytes(rowGroup.compressed_size_bytes)}</td>
                      <td className="px-3 py-2">{formatBytes(rowGroup.uncompressed_size_bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {inspection.key_value_metadata.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Writer metadata</h3>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-xs">
                {inspection.key_value_metadata.map((item) => (
                  <p key={item.key} className="font-mono">
                    {item.key}: {item.value ?? ""}
                  </p>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Preview (first 50 rows)</h3>
            <PreviewTable table={inspection.preview} />
          </section>

          {conversion && (
            <FileToolResult
              outputName={conversion.outputName}
              rowCount={conversion.rowCount}
              columnCount={conversion.columnCount}
              inputSizeBytes={inspection.file_size_bytes}
              outputSizeBytes={conversion.bytes.length}
              onDownload={() => downloadBlob(conversion.bytes, conversion.outputName)}
            />
          )}
        </div>
      )}
    </div>
  );
}
