import { useEffect, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { SchemaTable } from "../../components/SchemaTable";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  inspectAvro,
  type AvroInspectResult,
  type PreviewTable as PreviewTableData,
} from "../../lib/engine";
import { formatBytes } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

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

export function AvroFileInspectorTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [inspection, setInspection] = useState<AvroInspectResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInspection(null);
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
        const next = await inspectAvro(file);
        if (!stale) setInspection(next);
      } catch (inspectError) {
        if (!stale) setError(engineErrorMessage(inspectError, "Avro inspection failed"));
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Avro File Inspector</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          View schema, metadata, and a record preview.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".avro"]}
        label="Drop Avro or browse"
        sample={SAMPLES.eventsAvro}
        autoLoadSample={autoLoadSample}
      />

      {busy && <Busy label="Inspecting file..." />}
      {error && <ToolError error={{ message: error }} />}

      {inspection && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Records</p>
              <p className="mt-1 text-lg font-semibold">{inspection.record_count.toLocaleString()}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Fields</p>
              <p className="mt-1 text-lg font-semibold">{inspection.fields.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">Preview rows</p>
              <p className="mt-1 text-lg font-semibold">{inspection.preview.rows.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">File size</p>
              <p className="mt-1 text-lg font-semibold">{formatBytes(inspection.file_size_bytes)}</p>
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Schema fields</h3>
            <SchemaTable fields={inspection.fields} />
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Writer schema</h3>
            <pre className="max-h-96 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg-input)] p-3 text-xs text-[var(--text-secondary)]">
              {inspection.schema_json}
            </pre>
          </section>

          {inspection.user_metadata.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">User metadata</h3>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-xs">
                {inspection.user_metadata.map((item) => (
                  <p key={item.key} className="font-mono">
                    {item.key}: {item.value ?? ""}
                  </p>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Preview (first 50 records)</h3>
            <PreviewTable table={inspection.preview} />
          </section>
        </div>
      )}
    </div>
  );
}
