import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DEFAULT_TIMEZONE, SAMPLE_TIMESTAMP, TIMEZONES, type AppTimezone } from "./config";
import { convertTimestamp, formatTimestampOutput } from "./format";

export function TimestampConverterTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "timestamp-converter",
    initialValue: SAMPLE_TIMESTAMP,
    initialInput: props.initialInput,
  });
  const [timezone, setTimezone] = useState<AppTimezone>(DEFAULT_TIMEZONE);

  const result = useMemo(
    () => convertTimestamp(input, timezone),
    [input, timezone],
  );

  return (
    <ToolShell
      {...props}
      toolId="timestamp-converter"
      history={history}
      title="Unix Timestamp / ISO 8601 / Timezone"
      description="Convert Unix seconds, milliseconds, microseconds, and ISO timestamps across timezones."
      input={input}
      output={result.result ? formatTimestampOutput(result.result) : ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="plain"
      outputLanguage="plain"
      options={
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          Timezone
          <select
            value={timezone}
            onChange={(event) => setTimezone(event.target.value as AppTimezone)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </label>
      }
    />
  );
}
