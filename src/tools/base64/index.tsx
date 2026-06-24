import { useMemo, useState } from "react";
import { FileDropZone } from "../../components/FileDropZone";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DEFAULT_BASE64_MODE, SAMPLE_BASE64_TEXT, type Base64Mode } from "./config";
import { convertBase64, convertBase64File } from "./format";

export function Base64Tool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "base64",
    initialValue: SAMPLE_BASE64_TEXT,
    initialInput: props.initialInput,
  });
  const [mode, setMode] = useState<Base64Mode>(DEFAULT_BASE64_MODE);
  const [fileOutput, setFileOutput] = useState<string>("");
  const [fileError, setFileError] = useState<string | null>(null);

  const result = useMemo(() => convertBase64(input, mode), [input, mode]);
  const output = fileOutput || result.output || "";

  return (
    <ToolShell
      {...props}
      toolId="base64"
      history={history}
      title="Base64 Encode / Decode"
      description="Encode or decode text and files."
      input={input}
      output={output}
      error={
        fileError
          ? { message: fileError }
          : result.error ?? null
      }
      onInputChange={setInput}
      onClear={() => {
        clear();
        setFileOutput("");
        setFileError(null);
      }}
      footer={
        <FileDropZone
          label="Drop file for Base64"
          onPathsSelected={(paths) => {
            void (async () => {
              if (!paths[0]) return;
              const fileResult = await convertBase64File(paths[0], mode);
              if (fileResult.error) {
                setFileError(fileResult.error.message);
                setFileOutput("");
              } else {
                setFileError(null);
                setFileOutput(fileResult.output ?? "");
              }
            })();
          }}
        />
      }
      options={
        <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          Mode
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as Base64Mode)}
            className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
          >
            <option value="encode">Encode</option>
            <option value="decode">Decode</option>
          </select>
        </label>
      }
    />
  );
}
