import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DEFAULT_JSON_INDENT, JSON_INDENT_OPTIONS } from "./config";
import { formatJson, minifyJson } from "./format";

export function JsonFormatterTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "json-formatter",
    initialValue: '{"name":"orders","count":3,"active":true}',
    initialInput: props.initialInput,
  });
  const [indent, setIndent] = useState(DEFAULT_JSON_INDENT);
  const [compact, setCompact] = useState(false);

  const result = useMemo(
    () => (compact ? minifyJson(input) : formatJson(input, indent)),
    [compact, indent, input],
  );

  return (
    <ToolShell
      {...props}
      toolId="json-formatter"
      history={history}
      title="JSON Format / Validate"
      description="Pretty-print, validate, or minify JSON with inline error reporting."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="json"
      outputLanguage="json"
      acceptFiles={[".json", ".jsonl", ".txt"]}
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={compact}
              onChange={(event) => setCompact(event.target.checked)}
            />
            Minify
          </label>
          {!compact && (
            <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              Indent
              <select
                value={indent}
                onChange={(event) => setIndent(Number(event.target.value))}
                className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
              >
                {JSON_INDENT_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value} spaces
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      }
    />
  );
}
