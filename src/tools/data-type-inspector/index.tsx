import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { formatTypeInspection } from "./format";

export function DataTypeInspectorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "data-type-inspector",
    initialInput: props.initialInput,
  });

  const output = useMemo(() => formatTypeInspection(input), [input]);

  return (
    <ToolShell
      {...props}
      toolId="data-type-inspector"
      history={history}
      title="Data Type Inspector"
      description="Detect UUID, IP, timestamp, JSON, Base64, hex, JWT, cron and more from any value."
      input={input}
      output={output}
      onInputChange={setInput}
      onClear={clear}
      showFileDrop={false}
      inputLanguage="plain"
      outputLanguage="plain"
    />
  );
}
