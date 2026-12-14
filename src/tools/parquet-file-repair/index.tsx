import { useCallback, useEffect, useRef, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  repairParquet,
  type RepairPolicy,
  type RepairResult,
} from "../../lib/engine";
import { downloadBlob, outputNameFor } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

const POLICIES: { value: RepairPolicy; label: string; hint: string }[] = [
  { value: "skip", label: "Skip bad row groups", hint: "Recover every readable group." },
  { value: "stop", label: "Stop at first error", hint: "Abort if any group fails." },
];

function repairedName(inputName: string): string {
  return outputNameFor(inputName, "parquet").replace(/\.parquet$/i, "-repaired.parquet");
}

export function ParquetFileRepairTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [policy, setPolicy] = useState<RepairPolicy>("skip");
  const [result, setResult] = useState<RepairResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingSampleRun = useRef(false);

  const handleSampleLoaded = useCallback(() => {
    pendingSampleRun.current = true;
  }, []);

  useEffect(() => {
    setResult(null);
    setError(null);
    const runSample = pendingSampleRun.current;
    pendingSampleRun.current = false;
    if (!files[0] || !runSample) {
      setBusy(false);
      return;
    }

    let stale = false;
    const file = files[0].file;
    setPolicy("skip");
    void (async () => {
      setBusy(true);
      try {
        const repaired = await repairParquet(file, "skip");
        if (!stale) setResult(repaired);
      } catch (repairError) {
        if (!stale) {
          setError(engineErrorMessage(repairError, "Repair failed"));
          setResult(null);
        }
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files]);

  const repair = useCallback(async () => {
    if (!files[0]) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await repairParquet(files[0].file, policy));
    } catch (repairError) {
      setError(engineErrorMessage(repairError, "Repair failed"));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }, [files, policy]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Parquet File Repair</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Salvage readable row groups from a partially-corrupt Parquet file.
        </p>
      </div>

      <FileToolZone
        files={files}
        onFilesChange={setFiles}
        accept={[".parquet"]}
        label="Drop Parquet or browse"
        sample={SAMPLES.damagedParquet}
        onSampleLoaded={handleSampleLoaded}
        autoLoadSample={autoLoadSample}
      />

      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        On bad data
        <select
          aria-label="Repair policy"
          value={policy}
          onChange={(event) => setPolicy(event.target.value as RepairPolicy)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {POLICIES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-[var(--text-muted)]">
          {POLICIES.find((option) => option.value === policy)?.hint}
        </span>
      </label>

      <div>
        <button
          type="button"
          disabled={!files[0] || busy}
          onClick={() => void repair()}
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {busy ? "Repairing..." : "Repair"}
        </button>
      </div>

      {busy && <Busy label="Repairing..." />}
      {error && <ToolError error={{ message: error }} />}

      {result && (
        <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm">
          <p className="text-[var(--text-primary)]">
            Read{" "}
            <span className="font-semibold">
              {result.groupsRead} of {result.groupsTotal} row groups
            </span>
            {result.groupsFailed > 0 && (
              <span className="text-[var(--danger)]"> · {result.groupsFailed} failed</span>
            )}
          </p>
          <p className="text-[var(--text-secondary)]">
            {result.rowsRecovered.toLocaleString()} rows recovered
            {result.rowsLost > 0 && ` · ${result.rowsLost.toLocaleString()} rows lost`}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Recovery is at row-group granularity; damaged groups cannot be split further.
          </p>
          {result.bytes ? (
            <button
              type="button"
              onClick={() => downloadBlob(result.bytes!, repairedName(files[0].file.name))}
              className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              Download repaired .parquet
            </button>
          ) : (
            <p className="text-[var(--danger)]">No row groups could be recovered.</p>
          )}
        </div>
      )}
    </div>
  );
}
