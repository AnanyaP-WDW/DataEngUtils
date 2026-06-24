import { useEffect, useRef } from "react";
import { useLicense } from "../lib/license-context";

interface UseToolKeyboardShortcutsOptions {
  output: string;
  onClear?: () => void;
  onRun?: () => void;
  enabled?: boolean;
}

function isInputEditorFocused(container: HTMLElement | null): boolean {
  if (!container) return false;
  const active = document.activeElement;
  if (!active || !container.contains(active)) return false;
  return active.closest(".cm-editor") !== null;
}

function inputEditorHasSelection(container: HTMLElement | null): boolean {
  if (!container) return false;
  const selection = window.getSelection();
  return Boolean(selection && selection.toString().length > 0);
}

export function useToolKeyboardShortcuts({
  output,
  onClear,
  onRun,
  enabled = true,
}: UseToolKeyboardShortcutsOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { copyOutput } = useLicense();

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) return;

      if (!event.metaKey && !event.ctrlKey) return;

      const key = event.key.toLowerCase();

      if (key === "l" && onClear) {
        event.preventDefault();
        onClear();
        return;
      }

      if (key === "enter" && onRun) {
        event.preventDefault();
        onRun();
        return;
      }

      if (key === "c" && output) {
        const inputFocused = isInputEditorFocused(container);
        const hasSelection = inputEditorHasSelection(container);
        if (inputFocused && hasSelection) return;

        event.preventDefault();
        void copyOutput(output);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [copyOutput, enabled, onClear, onRun, output]);

  return containerRef;
}
