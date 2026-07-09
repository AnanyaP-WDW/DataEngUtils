import { useEffect, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps, ToolErrorInfo } from "../../lib/tool-types";
import { DEFAULT_HASH_ALGORITHM, HASH_ALGORITHMS, hashAll, hashInput, type HashAlgorithm } from "./format";

export function HashGeneratorTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "hash-generator",
    initialInput: props.initialInput,
  });
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>(DEFAULT_HASH_ALGORITHM);
  const [showAll, setShowAll] = useState(false);
  const [output, setOutput] = useState("");
  const [error, setError] = useState<ToolErrorInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = showAll
        ? await hashAll(input)
        : await hashInput(input, algorithm);
      if (!cancelled) {
        setOutput(result);
        setError(null);
      }
    })();
    return () => { cancelled = true; };
  }, [input, algorithm, showAll]);

  return (
    <ToolShell
      {...props}
      toolId="hash-generator"
      history={history}
      title="Hash Generator"
      description="Compute MD5, SHA-1, SHA-256, SHA-384, SHA-512 hashes of text input."
      input={input}
      output={output}
      error={error}
      onInputChange={setInput}
      onClear={clear}
      showFileDrop={false}
      inputLanguage="plain"
      outputLanguage="plain"
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(event) => setShowAll(event.target.checked)}
            />
            All algorithms
          </label>
          {!showAll && (
            <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              Algorithm
              <select
                value={algorithm}
                onChange={(event) => setAlgorithm(event.target.value as HashAlgorithm)}
                className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
              >
                {HASH_ALGORITHMS.map((a) => (
                  <option key={a.value} value={a.value}>{a.label}</option>
                ))}
              </select>
            </label>
          )}
        </>
      }
    />
  );
}
