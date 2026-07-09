import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { validateJsonSchema } from "./format";

export function JsonSchemaValidatorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "json-schema-validator",
    initialInput: props.initialInput,
  });

  const result = useMemo(() => validateJsonSchema(input), [input]);

  return (
    <ToolShell
      {...props}
      toolId="json-schema-validator"
      history={history}
      title="JSON Schema Validator"
      description="Validate JSON data against a JSON Schema. Separate schema and data with '---'."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="json"
      outputLanguage="plain"
    />
  );
}
