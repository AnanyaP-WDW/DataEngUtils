import { useCallback, useRef, useState } from "react";

interface FileDropZoneProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string[];
  multiple?: boolean;
  label?: string;
  className?: string;
  guardInteract?: () => boolean;
}

export function FileDropZone({
  onFilesSelected,
  accept,
  multiple = false,
  label = "Drop file or browse",
  className = "",
  guardInteract,
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);

  const handleFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      if (guardInteract && !guardInteract()) return;
      const next = multiple ? files : [files[0]];
      setSelectedNames(next.map((file) => file.name));
      onFilesSelected(next);
    },
    [guardInteract, multiple, onFilesSelected],
  );

  const browse = useCallback(() => {
    if (guardInteract && !guardInteract()) return;
    inputRef.current?.click();
  }, [guardInteract]);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={browse}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          browse();
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        handleFiles(Array.from(event.dataTransfer.files));
      }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-[background-color,border-color,box-shadow] ${
        isDragging
          ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--focus-ring)]"
          : "border-[var(--border-strong)] bg-[var(--bg-input)]/60 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
      } ${className}`}
    >
      <input
        ref={inputRef}
        type="file"
        hidden
        multiple={multiple}
        accept={accept?.join(",")}
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <div
        aria-hidden="true"
        className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]"
      >
        ↓
      </div>
      <p className="text-[13px] font-medium text-[var(--text-primary)]">{label}</p>
      {selectedNames.length > 0 && (
        <ul className="mt-3 w-full space-y-1 text-left text-xs text-[var(--text-secondary)]">
          {selectedNames.map((name) => (
            <li key={name} className="truncate font-mono">
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
