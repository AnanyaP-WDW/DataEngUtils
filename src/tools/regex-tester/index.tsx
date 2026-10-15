import { useMemo, useState } from "react";
import { CopyButton } from "../../components/CopyButton";
import { Editor } from "../../components/Editor";
import { SplitPane } from "../../components/SplitPane";
import { ToolError } from "../../components/ToolError";
import { ToolHistory } from "../../components/ToolHistory";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import {
  DEFAULT_REGEX_OPTIONS,
  SAMPLE_REGEX_INPUT,
  type RegexOptions,
} from "./config";
import { formatRegexOutput, runRegexTest } from "./format";

export function RegexTesterTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "regex-tester",
    initialValue: SAMPLE_REGEX_INPUT,
    initialInput: props.initialInput,
  });
  const [options, setOptions] = useState<RegexOptions>(DEFAULT_REGEX_OPTIONS);

  const result = useMemo(() => runRegexTest(input, options), [input, options]);
  const output = result.result ? formatRegexOutput(result.result, options.replaceMode) : "";

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Regex Tester
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Test patterns with multiline matching, capture groups, and replace mode.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={options.pattern}
            onChange={(event) =>
              setOptions((current) => ({ ...current, pattern: event.target.value }))
            }
            placeholder="Pattern"
            className="min-w-[180px] rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1 font-mono text-sm"
          />
          <input
            value={options.flags}
            onChange={(event) =>
              setOptions((current) => ({ ...current, flags: event.target.value }))
            }
            placeholder="flags"
            className="w-16 rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1 font-mono text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={options.replaceMode}
              onChange={(event) =>
                setOptions((current) => ({ ...current, replaceMode: event.target.checked }))
              }
            />
            Replace
          </label>
          {options.replaceMode && (
            <input
              value={options.replacement}
              onChange={(event) =>
                setOptions((current) => ({ ...current, replacement: event.target.value }))
              }
              placeholder="Replacement"
              className="min-w-[160px] rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1 font-mono text-sm"
            />
          )}
          <ToolHistory history={history} onSelect={setInput} />
        </div>
      </div>

      {result.error && <ToolError error={result.error} />}

      <div className="min-h-0 flex-1">
        <SplitPane
          initialRatio={props.splitPaneRatio}
          onRatioChange={props.onSplitPaneRatioChange}
          left={
            <div className="flex h-full min-h-0 flex-col gap-2 pr-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Input
                </span>
                <button
                  type="button"
                  onClick={clear}
                  className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Clear
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <Editor
                  value={input}
                  onChange={setInput}
                  language="plain"
                  theme={props.theme}
                  ariaLabel="Test text input"
                />
              </div>
            </div>
          }
          right={
            <div className="flex h-full min-h-0 flex-col gap-2 pl-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Matches / Output
                </span>
                <CopyButton text={output} />
              </div>
              {result.result && (
                <div className="max-h-32 overflow-auto rounded-md border border-[var(--border)] bg-[var(--bg-input)] p-2 font-mono text-xs leading-6 whitespace-pre-wrap">
                  {result.result.highlighted.map((segment, index) => (
                    <span
                      key={index}
                      className={
                        segment.match
                          ? "rounded bg-[var(--accent-soft)] text-[var(--accent)]"
                          : undefined
                      }
                    >
                      {segment.text}
                    </span>
                  ))}
                </div>
              )}
              <div className="min-h-0 flex-1">
                <Editor
                  value={output}
                  language="plain"
                  theme={props.theme}
                  readOnly
                  ariaLabel="Regex match output"
                />
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
