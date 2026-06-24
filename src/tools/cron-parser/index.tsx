import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  CRON_FLAVORS,
  DAY_LABELS,
  DEFAULT_CRON,
  DEFAULT_FLAVOR,
  type CronFlavor,
} from "./config";
import { formatCronOutput, parseCronExpression } from "./format";

function CronHeatmap({ grid }: { grid: boolean[][] }) {
  return (
    <div className="overflow-x-auto rounded-md border border-[var(--border)] p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        7-day heatmap (hour × weekday)
      </p>
      <div className="grid grid-cols-[auto_repeat(24,minmax(0,1fr))] gap-1 text-[10px]">
        <div />
        {Array.from({ length: 24 }, (_, hour) => (
          <div key={hour} className="text-center text-[var(--text-muted)]">
            {hour}
          </div>
        ))}
        {grid.map((row, dayIndex) => (
          <div key={dayIndex} className="contents">
            <div className="pr-2 text-[var(--text-muted)]">{DAY_LABELS[dayIndex]}</div>
            {row.map((active, hourIndex) => (
              <div
                key={`${dayIndex}-${hourIndex}`}
                title={`${DAY_LABELS[dayIndex]} ${hourIndex}:00`}
                className={`h-4 rounded-sm ${
                  active ? "bg-[var(--accent)]" : "bg-[var(--bg-hover)]"
                }`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CronParserTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "cron-parser",
    initialValue: DEFAULT_CRON,
    initialInput: props.initialInput,
  });
  const [flavor, setFlavor] = useState<CronFlavor>(DEFAULT_FLAVOR);

  const parsed = useMemo(
    () => parseCronExpression(input, flavor),
    [flavor, input],
  );

  const output = parsed.result ? formatCronOutput(parsed.result) : "";

  return (
    <ToolShell
      {...props}
      toolId="cron-parser"
      history={history}
      title="Cron Expression Parser"
      description="Human-readable schedule, next 10 runs, and a 7-day heatmap."
      input={input}
      output={output}
      error={parsed.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="plain"
      outputLanguage="plain"
      showFileDrop={false}
      footer={parsed.result ? <CronHeatmap grid={parsed.result.heatmap} /> : null}
      options={
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          Flavor
          <select
            value={flavor}
            onChange={(event) => setFlavor(event.target.value as CronFlavor)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            {CRON_FLAVORS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      }
    />
  );
}
