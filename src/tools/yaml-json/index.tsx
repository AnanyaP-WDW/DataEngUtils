import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DEFAULT_DIRECTION, type YamlJsonDirection } from "./config";
import { convertYamlJson } from "./format";

const INITIAL_YAML = `models:
  - name: orders
    columns:
      - name: id
        tests:
          - unique
          - not_null
`;

export function YamlJsonTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "yaml-json",
    initialValue: INITIAL_YAML,
    initialInput: props.initialInput,
  });
  const [direction, setDirection] = useState<YamlJsonDirection>(DEFAULT_DIRECTION);

  const result = useMemo(
    () => convertYamlJson(input, direction),
    [direction, input],
  );

  return (
    <ToolShell
      {...props}
      toolId="yaml-json"
      history={history}
      title="YAML ↔ JSON"
      description="Convert between YAML and JSON for dbt, Airflow, and config files."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage={direction === "yaml-to-json" ? "yaml" : "json"}
      outputLanguage={direction === "yaml-to-json" ? "json" : "yaml"}
      acceptFiles={[".yaml", ".yml", ".json"]}
      options={
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          Direction
          <select
            value={direction}
            onChange={(event) =>
              setDirection(event.target.value as YamlJsonDirection)
            }
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            <option value="yaml-to-json">YAML → JSON</option>
            <option value="json-to-yaml">JSON → YAML</option>
          </select>
        </label>
      }
    />
  );
}
