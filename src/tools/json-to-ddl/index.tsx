import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  DDL_DIALECTS,
  DEFAULT_DDL_OPTIONS,
  SAMPLE_JSON,
  type DdlOptions,
} from "./config";
import { generateDdl } from "./format";

export function JsonToDdlTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "json-to-ddl",
    initialValue: SAMPLE_JSON,
    initialInput: props.initialInput,
  });
  const [options, setOptions] = useState<DdlOptions>(DEFAULT_DDL_OPTIONS);

  const result = useMemo(() => generateDdl(input, options), [input, options]);

  return (
    <ToolShell
      {...props}
      toolId="json-to-ddl"
      history={history}
      title="JSON → CREATE TABLE"
      description="Infer schema from JSON and generate dialect-specific CREATE TABLE DDL."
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
                  dialect: event.target.value as DdlOptions["dialect"],
                }))
              }
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              {DDL_DIALECTS.map((dialect) => (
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
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={options.addAuditColumns}
              onChange={(event) =>
                setOptions((current) => ({
                  ...current,
                  addAuditColumns: event.target.checked,
                }))
              }
            />
            Audit columns
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={options.notNullRequired}
              onChange={(event) =>
                setOptions((current) => ({
                  ...current,
                  notNullRequired: event.target.checked,
                }))
              }
            />
            NOT NULL on required fields
          </label>
        </>
      }
    />
  );
}
