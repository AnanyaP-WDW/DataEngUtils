import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { SAMPLE_JSONL } from "./config";
import { formatJsonlOutput, inspectJsonl } from "./format";

export function JsonlInspectorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "jsonl-inspector",
    initialValue: SAMPLE_JSONL,
    initialInput: props.initialInput,
  });

  const result = useMemo(() => inspectJsonl(input), [input]);
  const output = result.result ? formatJsonlOutput(result.result) : "";

  return (
    <ToolShell
      {...props}
      toolId="jsonl-inspector"
      history={history}
      title="JSONL Inspector"
      description="Count, validate, and preview each record in a JSON Lines file."
      input={input}
      output={output}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="json"
      outputLanguage="plain"
      acceptFiles={[".jsonl", ".ndjson", ".txt", ".json"]}
    />
  );
}
