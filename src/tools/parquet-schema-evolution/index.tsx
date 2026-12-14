import { useEffect, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { ToolError } from "../../components/ToolError";
import {
  compareParquetSchemas,
  engineErrorMessage,
  type SchemaDiff,
  type SchemaEvolutionMode,
} from "../../lib/engine";
import { fileName } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

const MODES: { value: SchemaEvolutionMode; label: string; hint: string }[] = [
  {
    value: "backward",
    label: "Backward",
    hint: "Can code that expects the old schema read the new data?",
  },
  {
    value: "forward",
    label: "Forward",
    hint: "Can code that expects the new schema read the old data?",
  },
  { value: "none", label: "Diff only", hint: "Show differences without a compatibility verdict." },
];

function Verdict({ diff }: { diff: SchemaDiff }) {
  const label =
    diff.mode === "none"
      ? diff.compatible
        ? "Identical"
        : "Different"
      : diff.compatible
        ? "Compatible"
        : "Breaking change";
  const tone = diff.compatible
    ? "text-[var(--success)]"
    : "text-[var(--danger)]";
  return <span className={`font-semibold ${tone}`}>{label}</span>;
}

function DiffSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1">
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <div tabIndex={0} className="overflow-auto rounded-lg border border-[var(--border)]">
        {children}
      </div>
    </section>
  );
}

export function ParquetSchemaEvolutionTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [mode, setMode] = useState<SchemaEvolutionMode>("backward");
  const [diff, setDiff] = useState<SchemaDiff | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDiff(null);
    setError(null);
    if (files.length !== 2) {
      setBusy(false);
      return;
    }

    let stale = false;
    const [oldFile, newFile] = [files[0].file, files[1].file];
    void (async () => {
      setBusy(true);
      try {
        const next = await compareParquetSchemas(oldFile, newFile, mode);
        if (!stale) setDiff(next);
      } catch (compareError) {
        if (!stale) {
          setError(engineErrorMessage(compareError, "Comparison failed"));
          setDiff(null);
        }
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files, mode]);

  const modeHint = MODES.find((option) => option.value === mode)?.hint;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Parquet Schema Evolution
        </h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Compare two Parquet schemas and check compatibility across a pipeline change.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".parquet"]}
        multiple
        label="Drop the old file, then the new file"
        sample={SAMPLES.schemaEvolution}
        autoLoadSample={autoLoadSample}
      />

      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        Compatibility
        <select
          aria-label="Compatibility mode"
          value={mode}
          onChange={(event) => setMode(event.target.value as SchemaEvolutionMode)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {MODES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {modeHint && (
          <span className="text-xs text-[var(--text-muted)]">{modeHint}</span>
        )}
      </label>

      {files.length === 1 && (
        <p className="text-sm text-[var(--text-muted)]">
          Add a second file to compare (old, then new).
        </p>
      )}
      {busy && <Busy label="Comparing..." />}
      {error && <ToolError error={{ message: error }} />}

      {diff && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm">
            <p className="text-[var(--text-primary)]">
              <span className="font-mono">{fileName(files[0].file.name)}</span> →{" "}
              <span className="font-mono">{fileName(files[1].file.name)}</span>:{" "}
              <Verdict diff={diff} />
            </p>
            {diff.reasons.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-[var(--text-secondary)]">
                {diff.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
          </div>

          {diff.added.length > 0 && (
            <DiffSection title={`Added columns (${diff.added.length})`}>
              <table className="min-w-full text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Column</th>
                    <th className="px-3 py-2">Type</th>
                  </tr>
                </thead>
                <tbody>
                  {diff.added.map((field) => (
                    <tr key={field.name} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2 font-mono">{field.name}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">{field.dtype}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DiffSection>
          )}

          {diff.removed.length > 0 && (
            <DiffSection title={`Removed columns (${diff.removed.length})`}>
              <table className="min-w-full text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Column</th>
                    <th className="px-3 py-2">Type</th>
                  </tr>
                </thead>
                <tbody>
                  {diff.removed.map((field) => (
                    <tr key={field.name} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2 font-mono">{field.name}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">{field.dtype}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DiffSection>
          )}

          {(diff.retyped.length > 0 || diff.nullable_changed.length > 0) && (
            <DiffSection title="Changed columns">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Column</th>
                    <th className="px-3 py-2">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {diff.retyped.map((change) => (
                    <tr key={`type-${change.name}`} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2 font-mono">{change.name}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">
                        type {change.from} → {change.to}
                      </td>
                    </tr>
                  ))}
                  {diff.nullable_changed.map((change) => (
                    <tr key={`null-${change.name}`} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2 font-mono">{change.name}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">
                        {change.from ? "nullable" : "required"} →{" "}
                        {change.to ? "nullable" : "required"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DiffSection>
          )}

          {diff.added.length === 0 &&
            diff.removed.length === 0 &&
            diff.retyped.length === 0 &&
            diff.nullable_changed.length === 0 && (
              <p className="text-sm text-[var(--text-muted)]">
                The schemas are identical.
              </p>
            )}
        </div>
      )}
    </div>
  );
}
