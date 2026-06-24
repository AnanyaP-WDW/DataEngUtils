import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  DEFAULT_UUID_COUNT,
  DEFAULT_UUID_VERSION,
  UUID_VERSIONS,
  type UuidVersion,
} from "./config";
import { decodeUuid, generateUuidOutput } from "./format";

export function UuidGeneratorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "uuid-generator",
    initialValue: "",
    initialInput: props.initialInput,
  });
  const [version, setVersion] = useState<UuidVersion>(DEFAULT_UUID_VERSION);
  const [count, setCount] = useState(DEFAULT_UUID_COUNT);
  const [mode, setMode] = useState<"generate" | "decode">("generate");

  const decodeResult = useMemo(
    () => (mode === "decode" ? decodeUuid(input) : null),
    [input, mode],
  );

  const output =
    mode === "generate" ? generateUuidOutput(version, count) : decodeResult?.output ?? "";
  const error = decodeResult?.error ?? null;

  return (
    <ToolShell
      {...props}
      toolId="uuid-generator"
      history={history}
      title="UUID Generator"
      description="Generate UUID v1/v4/v7 in bulk or decode a UUID to timestamp."
      input={input}
      output={output}
      error={error}
      onInputChange={setInput}
      onClear={clear}
      showFileDrop={false}
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Mode
            <select
              value={mode}
              onChange={(event) => setMode(event.target.value as "generate" | "decode")}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              <option value="generate">Generate</option>
              <option value="decode">Decode</option>
            </select>
          </label>
          {mode === "generate" && (
            <>
              <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                Version
                <select
                  value={version}
                  onChange={(event) => setVersion(event.target.value as UuidVersion)}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
                >
                  {UUID_VERSIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                Count
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value))}
                  className="w-20 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
                />
              </label>
            </>
          )}
        </>
      }
    />
  );
}
