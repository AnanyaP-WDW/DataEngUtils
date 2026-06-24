import { useCallback, useEffect, useRef, useState } from "react";
import { saveSettings } from "../lib/settings";

interface SplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialRatio?: number;
  minRatio?: number;
  maxRatio?: number;
  onRatioChange?: (ratio: number) => void;
}

export function SplitPane({
  left,
  right,
  initialRatio = 0.5,
  minRatio = 0.2,
  maxRatio = 0.8,
  onRatioChange,
}: SplitPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(initialRatio);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setRatio(initialRatio);
  }, [initialRatio]);

  const updateRatio = useCallback(
    (clientX: number) => {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const next = (clientX - rect.left) / rect.width;
      const clamped = Math.min(maxRatio, Math.max(minRatio, next));
      setRatio(clamped);
      onRatioChange?.(clamped);
    },
    [maxRatio, minRatio, onRatioChange],
  );

  const ratioRef = useRef(ratio);
  ratioRef.current = ratio;

  useEffect(() => {
    if (!dragging) return;

    const onMove = (event: MouseEvent) => updateRatio(event.clientX);
    const onUp = () => {
      setDragging(false);
      void saveSettings({ splitPaneRatio: ratioRef.current });
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragging, updateRatio]);

  return (
    <div ref={containerRef} className="flex h-full min-h-0 w-full">
      <div
        className="min-h-0 min-w-0 overflow-hidden"
        style={{ width: `${ratio * 100}%` }}
      >
        {left}
      </div>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={Math.round(ratio * 100)}
        className="group relative z-10 w-3 shrink-0 cursor-col-resize"
        onMouseDown={() => setDragging(true)}
      >
        <div
          className={`absolute left-1/2 top-0 h-full w-px -translate-x-1/2 transition-colors ${
            dragging
              ? "bg-[var(--accent)]"
              : "bg-[var(--border)] group-hover:bg-[var(--accent)]"
          }`}
        />
      </div>

      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{right}</div>
    </div>
  );
}
