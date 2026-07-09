import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { generateMockSql } from "./format";

const SAMPLE = `CREATE TABLE orders (
  id UUID PRIMARY KEY,
  customer_email VARCHAR(255) NOT NULL,
  amount DECIMAL(10,2),
  status VARCHAR(50) DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL
);`;

export function MockSqlDataTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "mock-sql-data",
    initialValue: SAMPLE,
    initialInput: props.initialInput,
  });
  const [rowCount, setRowCount] = useState(10);

  const result = useMemo(() => generateMockSql(input, rowCount), [input, rowCount]);

  return (
    <ToolShell
      {...props}
      toolId="mock-sql-data"
      history={history}
      title="Mock SQL Data"
      description="Paste a CREATE TABLE statement to generate mock INSERT statements with realistic values."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="sql"
      outputLanguage="sql"
      options={
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          Rows
          <input
            type="number"
            min={1}
            max={1000}
            value={rowCount}
            onChange={(event) => setRowCount(Number(event.target.value))}
            className="w-20 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          />
        </label>
      }
    />
  );
}
