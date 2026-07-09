import { useEffect, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps, ToolErrorInfo } from "../../lib/tool-types";
import { DEFAULT_GZIP_MODE, type GzipMode } from "./config";
import { processGzip } from "./format";

export function GzipTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "gzip",
    initialInput: props.initialInput,
  });
  const [mode, setMode] = useState<GzipMode>(DEFAULT_GZIP_MODE);
  const [output, setOutput] = useState("");
  const [error, setError] = useState<ToolErrorInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await processGzip(input, mode);
      if (!cancelled) {
        setOutput(result.output ?? "");
        setError(result.error ?? null);
      }
    })();
    return () => { cancelled = true; };
  }, [input, mode]);

  return (
    <ToolShell
      {...props}
      toolId="gzip"
      history={history}
      title="Gzip Compress / Decompress"
      description="Compress text to gzip (base64) or decompress gzip base64 back to text."
      input={input}
      output={output}
      error={error}
      onInputChange={setInput}
      onClear={clear}
      showFileDrop={false}
      inputLanguage="plain"
      outputLanguage="plain"
      options={
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          Mode
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as GzipMode)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            <option value="compress">Compress</option>
            <option value="decompress">Decompress</option>
          </select>
        </label>
      }
    />
  );
}
