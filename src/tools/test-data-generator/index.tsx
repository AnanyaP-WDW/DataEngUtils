import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { generateTestData, type OutputFormat } from "./format";

const SAMPLE = JSON.stringify([
  { name: "id", type: "uuid" },
  { name: "email", type: "email" },
  { name: "age", type: "integer" },
  { name: "active", type: "boolean" },
], null, 2);

export function TestDataGeneratorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "test-data-generator",
    initialValue: SAMPLE,
    initialInput: props.initialInput,
  });
  const [count, setCount] = useState(10);
  const [format, setFormat] = useState<OutputFormat>("json");

  const result = useMemo(() => generateTestData(input, count, format), [input, count, format]);

  return (
    <ToolShell
      {...props}
      toolId="test-data-generator"
      history={history}
      title="Test Data Generator"
      description="Generate mock data from a column schema. JSON: [{name,type}] or 'name:type' per line."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="json"
      outputLanguage={format === "csv" ? "plain" : "json"}
      showFileDrop={false}
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Format
            <select
              value={format}
              onChange={(event) => setFormat(event.target.value as OutputFormat)}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              <option value="json">JSON</option>
              <option value="csv">CSV</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Rows
            <input
              type="number"
              min={1}
              max={10000}
              value={count}
              onChange={(event) => setCount(Number(event.target.value))}
              className="w-20 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            />
          </label>
        </>
      }
    />
  );
}
