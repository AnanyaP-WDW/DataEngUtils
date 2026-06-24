import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";

interface FileDropZoneProps {
  onPathsSelected: (paths: string[]) => void;
  accept?: string[];
  multiple?: boolean;
  label?: string;
  className?: string;
  guardInteract?: () => boolean;
}

export function FileDropZone({
  onPathsSelected,
  accept,
  multiple = false,
  label = "Drop file or browse",
  className = "",
  guardInteract,
}: FileDropZoneProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);

  const handlePaths = useCallback(
    (paths: string[]) => {
      if (paths.length === 0) return;
      if (guardInteract && !guardInteract()) return;
      const next = multiple ? paths : [paths[0]];
      setSelectedPaths(next);
      onPathsSelected(next);
    },
    [guardInteract, multiple, onPathsSelected],
  );

  const browse = useCallback(async () => {
    if (guardInteract && !guardInteract()) return;
    const selected = await open({
      multiple,
      filters: accept?.length
        ? [{ name: "Files", extensions: accept.map((ext) => ext.replace(/^\./, "")) }]
        : undefined,
    });

    if (!selected) return;

    const paths = Array.isArray(selected) ? selected : [selected];
    handlePaths(paths);
  }, [accept, guardInteract, handlePaths, multiple]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    void getCurrentWindow()
      .onDragDropEvent((event) => {
        const zone = zoneRef.current;
        if (!zone) return;

        if (event.payload.type === "over") {
          setIsDragging(true);
          return;
        }

        if (event.payload.type === "leave") {
          setIsDragging(false);
          return;
        }

        if (event.payload.type === "drop") {
          setIsDragging(false);
          handlePaths(event.payload.paths);
        }
      })
      .then((cleanup) => {
        unlisten = cleanup;
      });

    return () => {
      unlisten?.();
    };
  }, [handlePaths]);

  return (
    <div
      ref={zoneRef}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (guardInteract && !guardInteract()) return;
        void browse();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (guardInteract && !guardInteract()) return;
          void browse();
        }
      }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-[background-color,border-color,box-shadow] ${
        isDragging
          ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--focus-ring)]"
          : "border-[var(--border-strong)] bg-[var(--bg-input)]/60 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]"
      >
        ↓
      </div>
      <p className="text-[13px] font-medium text-[var(--text-primary)]">{label}</p>
      {selectedPaths.length > 0 && (
        <ul className="mt-3 w-full space-y-1 text-left text-xs text-[var(--text-secondary)]">
          {selectedPaths.map((path) => (
            <li key={path} className="truncate font-mono">
              {path}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
