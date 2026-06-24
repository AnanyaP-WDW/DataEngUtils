import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  DEFAULT_INSERT_OPTIONS,
  INSERT_DIALECTS,
  SAMPLE_INSERT_JSON,
  type InsertOptions,
} from "./config";
import { generateInserts } from "./format";

export function JsonToInsertTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "json-to-insert",
    initialValue: SAMPLE_INSERT_JSON,
    initialInput: props.initialInput,
  });
  const [options, setOptions] = useState<InsertOptions>(DEFAULT_INSERT_OPTIONS);

  const result = useMemo(() => generateInserts(input, options), [input, options]);

  return (
    <ToolShell
      {...props}
      toolId="json-to-insert"
      history={history}
      title="JSON → SQL INSERT"
      description="Generate INSERT statements from JSON objects or arrays."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="json"
      outputLanguage="sql"
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Dialect
            <select
              value={options.dialect}
              onChange={(event) =>
                setOptions((current) => ({
                  ...current,
                  dialect: event.target.value as InsertOptions["dialect"],
                }))
              }
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              {INSERT_DIALECTS.map((dialect) => (
                <option key={dialect.value} value={dialect.value}>
                  {dialect.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Table
            <input
              value={options.tableName}
              onChange={(event) =>
                setOptions((current) => ({ ...current, tableName: event.target.value }))
              }
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            />
          </label>
        </>
      }
    />
  );
}
