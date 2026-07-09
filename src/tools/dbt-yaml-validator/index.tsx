import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { validateDbtYaml } from "./format";

export function DbtYamlValidatorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "dbt-yaml-validator",
    initialInput: props.initialInput,
  });

  const result = useMemo(() => validateDbtYaml(input), [input]);

  return (
    <ToolShell
      {...props}
      toolId="dbt-yaml-validator"
      history={history}
      title="dbt YAML Validator"
      description="Validate dbt schema.yml — check models, columns, tests, and data_tests structure."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="yaml"
      outputLanguage="plain"
    />
  );
}
