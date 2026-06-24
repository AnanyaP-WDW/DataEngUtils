import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { stat } from "@tauri-apps/plugin-fs";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { fileName, formatBytes } from "../lib/tauri";

export interface SelectedFile {
  path: string;
  sizeBytes: number;
}

interface FileToolZoneProps {
  files: SelectedFile[];
  onFilesChange: (files: SelectedFile[]) => void;
  accept?: string[];
  multiple?: boolean;
  label?: string;
  guardInteract?: () => boolean;
}

async function toSelectedFiles(paths: string[]): Promise<SelectedFile[]> {
  const entries = await Promise.all(
    paths.map(async (path) => {
      try {
        const info = await stat(path);
        return { path, sizeBytes: info.size };
      } catch {
        // Size is informational only; never drop a valid pick if stat is blocked.
        return { path, sizeBytes: 0 };
      }
    }),
  );
  return entries;
}

export function FileToolZone({
  files,
  onFilesChange,
  accept,
  multiple = false,
  label = "Drop file or browse",
  guardInteract,
}: FileToolZoneProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const addPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      if (guardInteract && !guardInteract()) return;
      const nextPaths = multiple
        ? [...files.map((file) => file.path), ...paths]
        : [paths[0]];
      const unique = [...new Set(nextPaths)];
      onFilesChange(await toSelectedFiles(unique));
    },
    [files, guardInteract, multiple, onFilesChange],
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
    await addPaths(paths);
  }, [accept, addPaths, guardInteract, multiple]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    void getCurrentWindow()
      .onDragDropEvent((event) => {
        if (!zoneRef.current) return;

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
          void addPaths(event.payload.paths);
        }
      })
      .then((cleanup) => {
        unlisten = cleanup;
      });

    return () => {
      unlisten?.();
    };
  }, [addPaths]);

  const removeFile = (path: string) => {
    onFilesChange(files.filter((file) => file.path !== path));
  };

  return (
    <div className="space-y-3">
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
        }`}
      >
        <div
          aria-hidden="true"
          className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]"
        >
          ↓
        </div>
        <p className="text-[13px] font-medium text-[var(--text-primary)]">{label}</p>
      </div>

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li
              key={file.path}
              className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <div className="flex items-baseline">
                  {multiple && (
                    <span className="mr-2 text-xs text-[var(--text-muted)]">
                      {index + 1}.
                    </span>
                  )}
                  <span className="font-medium text-[var(--text-primary)]">
                    {fileName(file.path)}
                  </span>
                  {file.sizeBytes > 0 && (
                    <span className="ml-2 text-xs text-[var(--text-muted)]">
                      ({formatBytes(file.sizeBytes)})
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-[var(--text-muted)]">
                  {file.path}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeFile(file.path)}
                className="shrink-0 px-2 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                aria-label={`Remove ${fileName(file.path)}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
