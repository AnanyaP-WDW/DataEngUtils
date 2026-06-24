import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  DEFAULT_SQL_OPTIONS,
  INDENT_OPTIONS,
  KEYWORD_CASES,
  SQL_DIALECTS,
  type SqlFormatterOptions,
} from "./config";
import { formatSql } from "./format";

export function SqlFormatterTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "sql-formatter",
    initialValue: "select * from orders where status='pending'",
    initialInput: props.initialInput,
  });
  const [options, setOptions] = useState<SqlFormatterOptions>(DEFAULT_SQL_OPTIONS);
  const debouncedInput = useDebouncedValue(input, 300);

  const result = useMemo(
    () => formatSql(debouncedInput, options),
    [debouncedInput, options],
  );

  const optionControls = (
    <>
      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        Dialect
        <select
          value={options.dialect}
          onChange={(event) =>
            setOptions((current) => ({
              ...current,
              dialect: event.target.value as SqlFormatterOptions["dialect"],
            }))
          }
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {SQL_DIALECTS.map((dialect) => (
            <option key={dialect.value} value={dialect.value}>
              {dialect.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        Keywords
        <select
          value={options.keywordCase}
          onChange={(event) =>
            setOptions((current) => ({
              ...current,
              keywordCase: event.target.value as SqlFormatterOptions["keywordCase"],
            }))
          }
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {KEYWORD_CASES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        Indent
        <select
          value={options.indent}
          onChange={(event) =>
            setOptions((current) => ({
              ...current,
              indent: event.target.value as SqlFormatterOptions["indent"],
            }))
          }
          className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
        >
          {INDENT_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={options.dbtMode}
          onChange={(event) =>
            setOptions((current) => ({ ...current, dbtMode: event.target.checked }))
          }
        />
        dbt mode
      </label>
      <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={options.addSemicolon}
          onChange={(event) =>
            setOptions((current) => ({
              ...current,
              addSemicolon: event.target.checked,
            }))
          }
        />
        Add semicolon
      </label>
    </>
  );

  return (
    <ToolShell
      {...props}
      toolId="sql-formatter"
      history={history}
      title="SQL Formatter"
      description="Live SQL formatting with dialect, keyword case, and dbt mode."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="sql"
      outputLanguage="sql"
      options={optionControls}
      acceptFiles={[".sql", ".txt"]}
    />
  );
}
