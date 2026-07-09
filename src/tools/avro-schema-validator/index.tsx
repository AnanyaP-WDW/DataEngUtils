import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { validateAvroSchema } from "./format";

export function AvroSchemaValidatorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "avro-schema-validator",
    initialInput: props.initialInput,
  });

  const result = useMemo(() => validateAvroSchema(input), [input]);

  return (
    <ToolShell
      {...props}
      toolId="avro-schema-validator"
      history={history}
      title="Avro Schema Validator"
      description="Validate Avro schemas — check records, enums, arrays, maps, fixed types and field definitions."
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
