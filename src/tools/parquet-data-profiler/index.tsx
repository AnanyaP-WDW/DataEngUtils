import { useEffect, useState } from "react";
import { FileToolZone, type SelectedFile } from "../../components/FileToolZone";
import { Busy } from "../../components/Spinner";
import { ToolError } from "../../components/ToolError";
import {
  engineErrorMessage,
  profileParquet,
  type ColumnProfile,
  type Histogram,
  type ProfileResult,
} from "../../lib/engine";
import { fileName } from "../../lib/files";
import { SAMPLES } from "../../lib/samples";
import type { ToolComponentProps } from "../../lib/tool-types";

const SAMPLE_OPTIONS = [
  { value: "0", label: "All rows" },
  { value: "100000", label: "Sample first 100,000" },
  { value: "1000000", label: "Sample first 1,000,000" },
];

function HistogramBars({ histogram }: { histogram: Histogram }) {
  const peak = Math.max(...histogram.bins, 1);
  return (
    <div
      aria-hidden="true"
      title={`${histogram.min} … ${histogram.max}`}
      className="flex h-6 w-32 items-end gap-px"
    >
      {histogram.bins.map((count, index) => (
        <div
          key={index}
          className="flex-1 rounded-sm bg-[var(--accent)]"
          style={{ height: `${Math.max((count / peak) * 100, 2)}%` }}
        />
      ))}
    </div>
  );
}

function Distribution({ profile }: { profile: ColumnProfile }) {
  if (profile.histogram) return <HistogramBars histogram={profile.histogram} />;
  if (profile.top_values && profile.top_values.length > 0) {
    return (
      <span className="font-mono text-[11px] text-[var(--text-muted)]">
        {profile.top_values
          .slice(0, 4)
          .map((entry) => `${entry.value} (${entry.count})`)
          .join(", ")}
      </span>
    );
  }
  return <span className="text-[var(--text-muted)]">—</span>;
}

function number(value: number | null | undefined, digits = 2): string {
  return value == null ? "—" : value.toFixed(digits);
}

export function ParquetDataProfilerTool({ autoLoadSample }: ToolComponentProps) {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [sample, setSample] = useState("0");
  const [result, setResult] = useState<ProfileResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setResult(null);
    setError(null);
    if (!files[0]) {
      setBusy(false);
      return;
    }

    let stale = false;
    const file = files[0].file;
    const sampleCap = Number(sample);
    void (async () => {
      setBusy(true);
      try {
        const next = await profileParquet(file, sampleCap);
        if (!stale) setResult(next);
      } catch (profileError) {
        if (!stale) {
          setError(engineErrorMessage(profileError, "Profiling failed"));
          setResult(null);
        }
      } finally {
        if (!stale) setBusy(false);
      }
    })();

    return () => {
      stale = true;
    };
  }, [files, sample]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Parquet Data Profiler</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Null percentages, distinct counts, ranges, and distributions per column.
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
        Scope
        <select
          aria-label="Profile scope"
          value={sample}
          onChange={(event) => setSample(event.target.value)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {SAMPLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {busy && <Busy label="Profiling..." />}
      {error && <ToolError error={{ message: error }} />}

      {result && (
        <div className="space-y-2">
          <p className="text-sm text-[var(--text-secondary)]">
            {fileName(files[0]?.file.name ?? "")}: {result.total_rows.toLocaleString()} rows
            {result.sampled
              ? ` (profiled first ${result.sampled_rows.toLocaleString()})`
              : ""}
          </p>

          <div
            tabIndex={0}
            className="overflow-auto rounded-lg border border-[var(--border)]"
          >
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2">Column</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Nulls</th>
                  <th className="px-3 py-2">Distinct</th>
                  <th className="px-3 py-2">Min</th>
                  <th className="px-3 py-2">Max</th>
                  <th className="px-3 py-2">Mean</th>
                  <th className="px-3 py-2">Std</th>
                  <th className="px-3 py-2">Distribution</th>
                </tr>
              </thead>
              <tbody>
                {result.columns.map((profile) => (
                  <tr key={profile.name} className="border-t border-[var(--border)]">
                    <td className="px-3 py-2 font-mono">{profile.name}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{profile.dtype}</td>
                    <td className="px-3 py-2">
                      {profile.null_count.toLocaleString()} (
                      {profile.null_percent.toFixed(1)}%)
                    </td>
                    <td className="px-3 py-2">
                      {profile.distinct == null
                        ? "—"
                        : `${profile.distinct.toLocaleString()}${
                            profile.distinct_capped ? " (capped)" : ""
                          }`}
                    </td>
                    <td className="max-w-48 truncate px-3 py-2 font-mono">
                      {profile.min ?? "—"}
                    </td>
                    <td className="max-w-48 truncate px-3 py-2 font-mono">
                      {profile.max ?? "—"}
                    </td>
                    <td className="px-3 py-2">{number(profile.mean)}</td>
                    <td className="px-3 py-2">{number(profile.stddev)}</td>
                    <td className="px-3 py-2">
                      {profile.supported ? (
                        <Distribution profile={profile} />
                      ) : (
                        <span className="text-[var(--text-muted)]">not profiled</span>
                      )}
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
