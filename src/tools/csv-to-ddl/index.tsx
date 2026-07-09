import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DDL_DIALECTS, type DdlDialect } from "../json-to-ddl/config";
import { csvToDdl, DEFAULT_CSV_DDL_OPTIONS, type CsvDdlOptions } from "./format";

const SAMPLE_CSV = `id,email,age,created_at,is_active
1,alice@test.com,30,2024-01-15T10:30:00Z,true
2,bob@test.com,25,2024-02-20T08:00:00Z,false`;

export function CsvToDdlTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "csv-to-ddl",
    initialValue: SAMPLE_CSV,
    initialInput: props.initialInput,
  });
  const [options, setOptions] = useState<CsvDdlOptions>(DEFAULT_CSV_DDL_OPTIONS);

  const result = useMemo(() => csvToDdl(input, options), [input, options]);

  return (
    <ToolShell
      {...props}
      toolId="csv-to-ddl"
      history={history}
      title="CSV → CREATE TABLE"
      description="Infer column types from CSV data and generate dialect-specific CREATE TABLE DDL."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="plain"
      outputLanguage="sql"
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Dialect
            <select
              value={options.dialect}
              onChange={(event) => setOptions((current) => ({ ...current, dialect: event.target.value as DdlDialect }))}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              {DDL_DIALECTS.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Table
            <input
              value={options.tableName}
              onChange={(event) => setOptions((current) => ({ ...current, tableName: event.target.value }))}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={options.hasHeader}
              onChange={(event) => setOptions((current) => ({ ...current, hasHeader: event.target.checked }))}
            />
            Has header
          </label>
        </>
      }
    />
  );
}
