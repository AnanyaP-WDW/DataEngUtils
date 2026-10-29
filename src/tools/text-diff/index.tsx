import { useCallback, useMemo, useState } from "react";
import { CopyButton } from "../../components/CopyButton";
import { Editor } from "../../components/Editor";
import { LockedInputSurface } from "../../components/LockedInputSurface";
import { SplitPane } from "../../components/SplitPane";
import { useToolInput } from "../../hooks/useToolInput";
import { useToolLock } from "../../hooks/useToolLock";
import type { ToolComponentProps } from "../../lib/tool-types";
import { DEFAULT_DIFF_VIEW, SAMPLE_LEFT, SAMPLE_RIGHT, type DiffView } from "./config";
import { buildTextDiff } from "./format";

export function TextDiffTool(props: ToolComponentProps) {
  const { locked, requireUnlock } = useToolLock("text-diff");
  const leftInput = useToolInput({
    toolId: "text-diff-left",
    initialValue: SAMPLE_LEFT,
    enableHistory: false,
  });
  const rightInput = useToolInput({
    toolId: "text-diff-right",
    initialValue: SAMPLE_RIGHT,
    enableHistory: false,
  });
  const [view, setView] = useState<DiffView>(DEFAULT_DIFF_VIEW);

  const guardedLeftChange = useCallback(
    (value: string) => {
      if (!requireUnlock()) return;
      leftInput.setInput(value);
    },
    [leftInput, requireUnlock],
  );

  const guardedRightChange = useCallback(
    (value: string) => {
      if (!requireUnlock()) return;
      rightInput.setInput(value);
    },
    [rightInput, requireUnlock],
  );

  const result = useMemo(
    () => buildTextDiff(leftInput.input, rightInput.input, view),
    [leftInput.input, rightInput.input, view],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Text Diff Checker</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Compare two text inputs side-by-side or inline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            View
            <select
              value={view}
              onChange={(event) => setView(event.target.value as DiffView)}
              className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
            >
              <option value="side-by-side">Side-by-side</option>
              <option value="inline">Inline</option>
            </select>
          </label>
          <CopyButton text={result.output ?? ""} />
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <SplitPane
          initialRatio={props.splitPaneRatio}
          onRatioChange={props.onSplitPaneRatioChange}
          left={
            <div className="flex h-full min-h-0 flex-col gap-2 pr-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Left
              </span>
              <LockedInputSurface
                locked={locked}
                requireUnlock={requireUnlock}
                className="min-h-0 flex-1"
              >
                <Editor
                  value={leftInput.input}
                  onChange={locked ? undefined : guardedLeftChange}
                  language="plain"
                  theme={props.theme}
                  readOnly={locked}
                  ariaLabel="Original text"
                />
              </LockedInputSurface>
            </div>
          }
          right={
            <div className="flex h-full min-h-0 flex-col gap-2 pl-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Right
              </span>
              <LockedInputSurface
                locked={locked}
                requireUnlock={requireUnlock}
                className="min-h-0 flex-1"
              >
                <Editor
                  value={rightInput.input}
                  onChange={locked ? undefined : guardedRightChange}
                  language="plain"
                  theme={props.theme}
                  readOnly={locked}
                  ariaLabel="Changed text"
                />
              </LockedInputSurface>
            </div>
          }
        />
      </div>

      <div className="min-h-[160px] shrink-0">
        <Editor
          value={result.output ?? ""}
          language="plain"
          theme={props.theme}
          readOnly
          ariaLabel="Diff output"
        />
      </div>
    </div>
  );
}
