import { useCallback } from "react";
import { CopyButton } from "./CopyButton";
import { Editor } from "./Editor";
import { FileDropZone } from "./FileDropZone";
import { LockedInputSurface } from "./LockedInputSurface";
import { SplitPane } from "./SplitPane";
import { ToolError } from "./ToolError";
import { ToolHistory } from "./ToolHistory";
import { readClipboardText } from "../lib/clipboard";
import { useToolKeyboardShortcuts } from "../hooks/useToolKeyboardShortcuts";
import { useToolLock } from "../hooks/useToolLock";
import type { ToolShellProps } from "../lib/tool-types";

export function ToolShell({
  toolId,
  title,
  description,
  input,
  output,
  onInputChange,
  onClear,
  onRun,
  inputLanguage = "plain",
  outputLanguage = "plain",
  error,
  options,
  acceptFiles = [".txt", ".sql", ".json", ".yaml", ".yml", ".jwt"],
  showFileDrop = true,
  footer,
  history = [],
  theme,
  splitPaneRatio,
  onSplitPaneRatioChange,
}: ToolShellProps) {
  const { locked, requireUnlock } = useToolLock(toolId);

  const guardedInputChange = useCallback(
    (value: string) => {
      if (!requireUnlock()) return;
      onInputChange(value);
    },
    [onInputChange, requireUnlock],
  );

  const guardedClear = useCallback(() => {
    if (!requireUnlock() || !onClear) return;
    onClear();
  }, [onClear, requireUnlock]);

  const guardedRun = useCallback(() => {
    if (!requireUnlock() || !onRun) return;
    onRun();
  }, [onRun, requireUnlock]);

  const handlePaste = useCallback(async () => {
    if (!requireUnlock()) return;
    const text = await readClipboardText();
    if (text) guardedInputChange(text);
  }, [guardedInputChange, requireUnlock]);

  const containerRef = useToolKeyboardShortcuts({
    output,
    onClear: onClear ? guardedClear : undefined,
    onRun: onRun ? guardedRun : undefined,
  });

  return (
    <div
      ref={containerRef}
      className="flex h-full min-h-0 flex-col gap-3 p-4 outline-none"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-sm text-[var(--text-muted)]">{description}</p>
          )}
        </div>
        {options && (
          <div className="flex flex-wrap items-center gap-2">{options}</div>
        )}
        <ToolHistory
          history={history}
          onSelect={(value) => {
            if (!requireUnlock()) return;
            onInputChange(value);
          }}
        />
      </div>

      {error && <ToolError error={error} />}

      {showFileDrop && (
        <div className="shrink-0">
          <FileDropZone
            multiple={false}
            accept={acceptFiles}
            label="Drop file or browse"
            guardInteract={requireUnlock}
            onFilesSelected={(files) => {
              void (async () => {
                if (!files[0]) return;
                guardedInputChange(await files[0].text());
              })();
            }}
          />
        </div>
      )}

      <div className="min-h-0 flex-1">
        <SplitPane
          initialRatio={splitPaneRatio}
          onRatioChange={onSplitPaneRatioChange}
          left={
            <div className="flex h-full min-h-0 flex-col gap-2 pr-2">
              <div className="flex h-9 shrink-0 items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Input
                </span>
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Paste
                </button>
              </div>
              <LockedInputSurface
                locked={locked}
                requireUnlock={requireUnlock}
                className="min-h-0 flex-1"
              >
                <Editor
                  value={input}
                  onChange={locked ? undefined : guardedInputChange}
                  language={inputLanguage}
                  theme={theme}
                  readOnly={locked}
                  placeholderText="Type or paste input..."
                  ariaLabel={`${title} input`}
                />
              </LockedInputSurface>
            </div>
          }
          right={
            <div className="flex h-full min-h-0 flex-col gap-2 pl-2">
              <div className="flex h-9 shrink-0 items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Output
                </span>
                <div className="flex items-center gap-2">
                  {onClear && (
                    <button
                      type="button"
                      onClick={guardedClear}
                      className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      Clear
                    </button>
                  )}
                  <CopyButton text={output} />
                </div>
              </div>
              <div className="min-h-0 flex-1">
                <Editor
                  value={output}
                  language={outputLanguage}
                  theme={theme}
                  readOnly
                  placeholderText="Output appears here..."
                  ariaLabel={`${title} output`}
                />
              </div>
            </div>
          }
        />
      </div>

      {footer}
    </div>
  );
}
