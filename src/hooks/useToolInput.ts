import { useCallback, useEffect, useState } from "react";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { detectClipboardForTool, readClipboardText } from "../lib/clipboard";
import { getToolHistory, recordToolInput } from "../lib/history";
import { useDebouncedValue } from "./useDebouncedValue";

interface UseToolInputOptions {
  toolId: string;
  initialValue?: string;
  initialInput?: string;
  enableClipboardDetect?: boolean;
  enableHistory?: boolean;
}

export function useToolInput({
  toolId,
  initialValue = "",
  initialInput,
  enableClipboardDetect = false,
  enableHistory = true,
}: UseToolInputOptions) {
  const [input, setInput] = useState(initialInput ?? initialValue);
  const [history, setHistory] = useState<string[]>([]);
  const debouncedInput = useDebouncedValue(input, 500);

  useEffect(() => {
    if (initialInput) {
      setInput(initialInput);
    }
  }, [initialInput]);

  useEffect(() => {
    if (!enableHistory) return;
    void getToolHistory(toolId).then(setHistory);
  }, [enableHistory, toolId]);

  useEffect(() => {
    if (!enableClipboardDetect || initialInput) return;

    void (async () => {
      const clipboard = await readClipboardText();
      const detected = detectClipboardForTool(toolId, clipboard);
      if (detected) {
        setInput(detected);
      }
    })();
  }, [enableClipboardDetect, initialInput, toolId]);

  useEffect(() => {
    if (!enableHistory) return;
    void recordToolInput(toolId, debouncedInput).then(() =>
      getToolHistory(toolId).then(setHistory),
    );
  }, [debouncedInput, enableHistory, toolId]);

  const loadFromPaths = useCallback(async (paths: string[]) => {
    if (paths.length === 0) return;
    const contents = await Promise.all(
      paths.map((path) => readTextFile(path)),
    );
    setInput(contents.join("\n\n"));
  }, []);

  const clear = useCallback(() => {
    setInput("");
  }, []);

  return { input, setInput, loadFromPaths, clear, history };
}
