import { useCallback, useRef, useState } from "react";
import {
  MAX_SIZE_BYTES,
  WARN_SIZE_BYTES,
  checkFileSize,
  fileName,
  formatBytes,
} from "../lib/files";

export interface SelectedFile {
  file: File;
}

interface FileToolZoneProps {
  files: SelectedFile[];
  onFilesChange: (files: SelectedFile[]) => void;
  accept?: string[];
  multiple?: boolean;
  label?: string;
  className?: string;
  guardInteract?: () => boolean;
}

export function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function buildNotice(refused: File[], warned: File[]): string | null {
  const parts: string[] = [];
  if (refused.length > 0) {
    parts.push(
      `${refused.length} file(s) larger than ${formatBytes(MAX_SIZE_BYTES)} were skipped — too large to process in the browser.`,
    );
  }
  if (warned.length > 0) {
    parts.push(
      `${warned.length} large file(s) over ${formatBytes(WARN_SIZE_BYTES)} may be slow.`,
    );
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

export function FileToolZone({
  files,
  onFilesChange,
  accept,
  multiple = false,
  label = "Drop files or browse",
  className = "",
  guardInteract,
}: FileToolZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const addFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return;
      if (guardInteract && !guardInteract()) return;

      const refused = incoming.filter((file) => checkFileSize(file.size) === "refuse");
      const warned = incoming.filter((file) => checkFileSize(file.size) === "warn");
      const accepted = incoming.filter((file) => checkFileSize(file.size) !== "refuse");
      setNotice(buildNotice(refused, warned));

      if (accepted.length === 0) return;
      const used = multiple ? accepted : accepted.slice(0, 1);
      if (multiple) {
        const seen = new Set<string>();
        onFilesChange(
          [...files, ...used.map((file) => ({ file }))].filter((entry) => {
            const key = fileKey(entry.file);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          }),
        );
      } else {
        onFilesChange(used.map((file) => ({ file })));
      }
    },
    [files, guardInteract, multiple, onFilesChange],
  );

  const browse = useCallback(() => {
    if (guardInteract && !guardInteract()) return;
    inputRef.current?.click();
  }, [guardInteract]);

  return (
    <div className="space-y-2">
      <div
        data-testid="file-tool-zone"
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
          addFiles(Array.from(event.dataTransfer.files));
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-6 text-center transition-[background-color,border-color,box-shadow] ${
          isDragging
            ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--focus-ring)]"
            : "border-[var(--border-strong)] bg-[var(--bg-input)]/60 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
        } ${className}`}
      >
        <input
          ref={inputRef}
          data-testid="file-tool-input"
          type="file"
          hidden
          multiple={multiple}
          accept={accept?.join(",")}
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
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
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Everything stays on your device.
        </p>
      </div>

      {notice && (
        <p role="status" className="text-xs text-[var(--text-muted)]">
          {notice}
        </p>
      )}

      {files.length > 0 && (
        <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
          {files.map((entry, index) => (
            <li
              key={fileKey(entry.file)}
              className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-1"
            >
              <span className="min-w-0 truncate font-mono">{fileName(entry.file.name)}</span>
              <span className="shrink-0 text-[var(--text-muted)]">
                {formatBytes(entry.file.size)}
              </span>
              <button
                type="button"
                aria-label={`Remove ${entry.file.name}`}
                onClick={() =>
                  onFilesChange(files.filter((_, itemIndex) => itemIndex !== index))
                }
                className="shrink-0 rounded px-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
