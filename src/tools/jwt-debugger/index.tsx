import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { SAMPLE_JWT } from "./config";
import { debugJwt, formatJwtOutput } from "./decode";

export function JwtDebuggerTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "jwt-debugger",
    initialValue: SAMPLE_JWT,
    initialInput: props.initialInput,
    // Tokens are credentials; never keep them in recent-input storage.
    enableHistory: false,
  });

  const parsed = useMemo(() => debugJwt(input), [input]);
  const output = parsed.result ? formatJwtOutput(parsed.result) : "";

  return (
    <ToolShell
      {...props}
      toolId="jwt-debugger"
      history={history}
      title="JWT Debugger"
      description="Inspect JWT headers, payloads, expiry, and algorithm without sending data online."
      input={input}
      output={output}
      error={parsed.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="plain"
      outputLanguage="json"
      acceptFiles={[".jwt", ".txt"]}
    />
  );
}
