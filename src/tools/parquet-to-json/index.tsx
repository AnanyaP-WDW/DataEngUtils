import { useEffect, useState } from "react";
import { CopyButton } from "../../components/CopyButton";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  parquetToJson,
  type JsonMode,
} from "../../lib/engine";
import { downloadBlob, outputNameFor } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

const MODE_OPTIONS: { value: JsonMode; label: string }[] = [
  { value: "schema", label: "Schema only" },
  { value: "schema_preview", label: "Schema + preview (50 rows)" },
  { value: "rows", label: "All rows" },
];

export function ParquetToJsonTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [mode, setMode] = useState<JsonMode>("schema_preview");
  const [output, setOutput] = useState("");
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [outputName, setOutputName] = useState("data.json");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setOutput("");
    setBytes(null);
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
        const result = await parquetToJson(file, mode);
        if (stale) return;
        setBytes(result.bytes);
        setOutput(new TextDecoder().decode(result.bytes));
        setOutputName(outputNameFor(file.name, "json"));
      } catch (convertError) {
        if (!stale) {
          setError(engineErrorMessage(convertError, "Conversion failed"));
          setBytes(null);
          setOutput("");
        }
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files, mode]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          Parquet → JSON
        </h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Export a Parquet file as JSON — schema, schema with a preview, or all rows.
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

      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        Output
        <select
          aria-label="JSON output mode"
          value={mode}
          onChange={(event) => setMode(event.target.value as JsonMode)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {busy && <Busy label="Converting..." />}
      {error && <ToolError error={{ message: error }} />}

      {output && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => bytes && downloadBlob(bytes, outputName)}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Download .json
            </button>
            <CopyButton text={output} />
          </div>
          <pre
            tabIndex={0}
            aria-label="JSON result"
            className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg-input)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]"
          >
            {output}
          </pre>
        </div>
      )}
    </div>
  );
}
