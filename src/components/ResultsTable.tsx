import { useCallback, useEffect, useRef, useState } from "react";

interface ResultsTableProps {
  columns: string[];
  rows: string[][];
  ariaLabel?: string;
}

const ROW_HEIGHT = 28;
const OVERSCAN = 10;

/**
 * Windowed results table: renders only the visible rows (plus overscan) so a
 * 1,000-row preview stays cheap. Cells are click-to-copy and show the full value
 * on hover.
 */
export function ResultsTable({
  columns,
  rows,
  ariaLabel = "Query results",
}: ResultsTableProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<[number, number]>([0, Math.min(rows.length, 40)]);
  const [copied, setCopied] = useState<string | null>(null);

  const updateRange = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const visible = Math.ceil(element.clientHeight / ROW_HEIGHT) || 1;
    const start = Math.max(0, Math.floor(element.scrollTop / ROW_HEIGHT) - OVERSCAN);
    const end = Math.min(rows.length, start + visible + OVERSCAN * 2);
    setRange((current) =>
      current[0] === start && current[1] === end ? current : [start, end],
    );
  }, [rows.length]);

  useEffect(() => {
    updateRange();
  }, [updateRange, rows]);

  const copyCell = useCallback((value: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(value);
      window.setTimeout(
        () => setCopied((current) => (current === value ? null : current)),
        1200,
      );
    });
  }, []);

  const [start, end] = range;
  const topPad = start * ROW_HEIGHT;
  const bottomPad = Math.max(0, (rows.length - end) * ROW_HEIGHT);

  return (
    <div className="relative min-h-64 flex-1">
      <div
        ref={scrollRef}
        onScroll={updateRange}
        tabIndex={0}
        role="region"
        aria-label={ariaLabel}
        className="h-full overflow-auto rounded-lg border border-[var(--border)]"
      >
        <table className="min-w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-[var(--bg-elevated)] text-[var(--text-muted)]">
            <tr>
              {columns.map((column) => (
                <th key={column} className="border-b border-[var(--border)] px-3 py-2 font-semibold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {topPad > 0 && (
              <tr aria-hidden="true">
                <td colSpan={columns.length} style={{ height: topPad, padding: 0, border: 0 }} />
              </tr>
            )}
            {rows.slice(start, end).map((row, index) => (
              <tr
                key={start + index}
                style={{ height: ROW_HEIGHT }}
                className="border-t border-[var(--border)]"
              >
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    title={cell}
                    onClick={() => copyCell(cell)}
                    className="max-w-80 cursor-copy truncate px-3 py-1 font-mono hover:bg-[var(--bg-hover)]"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
            {bottomPad > 0 && (
              <tr aria-hidden="true">
                <td colSpan={columns.length} style={{ height: bottomPad, padding: 0, border: 0 }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {copied !== null && (
        <div
          role="status"
          className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-[var(--accent)] px-2 py-1 text-xs text-white shadow"
        >
          Copied cell
        </div>
      )}
    </div>
  );
}
