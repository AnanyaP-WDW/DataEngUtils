import { useCallback, useEffect, useState } from "react";
import { getToolHistory, recordToolInput } from "../lib/history";
import { useDebouncedValue } from "./useDebouncedValue";

interface UseToolInputOptions {
  toolId: string;
  initialValue?: string;
  initialInput?: string;
  enableHistory?: boolean;
}

export function useToolInput({
  toolId,
  initialValue = "",
  initialInput,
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
    if (!enableHistory) return;
    void recordToolInput(toolId, debouncedInput).then(() =>
      getToolHistory(toolId).then(setHistory),
    );
  }, [debouncedInput, enableHistory, toolId]);

  const clear = useCallback(() => {
    setInput("");
  }, []);

  return { input, setInput, clear, history };
}
