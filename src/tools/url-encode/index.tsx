import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DEFAULT_URL_MODE, SAMPLE_URL, type UrlMode } from "./config";
import { convertUrl, type UrlOperation } from "./format";

export function UrlEncodeTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "url-encode",
    initialValue: SAMPLE_URL,
    initialInput: props.initialInput,
  });
  const [operation, setOperation] = useState<UrlOperation>("encode");
  const [mode, setMode] = useState<UrlMode>(DEFAULT_URL_MODE);

  const result = useMemo(
    () => convertUrl(input, operation, mode),
    [input, mode, operation],
  );

  return (
    <ToolShell
      {...props}
      toolId="url-encode"
      history={history}
      title="URL Encode / Decode"
      description="Encode or decode full URLs or individual URL components."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      showFileDrop={false}
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Operation
            <select
              value={operation}
              onChange={(event) => setOperation(event.target.value as UrlOperation)}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              <option value="encode">Encode</option>
              <option value="decode">Decode</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Mode
            <select
              value={mode}
              onChange={(event) => setMode(event.target.value as UrlMode)}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              <option value="component">Component</option>
              <option value="full">Full URL</option>
            </select>
          </label>
        </>
      }
    />
  );
}
