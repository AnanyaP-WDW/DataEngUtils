import { getToolById } from "../lib/tools";

interface ClipboardBannerProps {
  label: string;
  toolName: string;
  onOpen: () => void;
  onDismiss: () => void;
}

export function ClipboardBanner({
  label,
  toolName,
  onOpen,
  onDismiss,
}: ClipboardBannerProps) {
  return (
    <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-2 text-[13px] shadow-lg backdrop-blur-xl">
      <p className="min-w-0 text-[var(--text-primary)]">
        <span className="font-medium">Detected {label}</span>
        <span className="text-[var(--text-muted)]"> in clipboard</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="h-7 rounded-md bg-[var(--accent)] px-3 text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-hover)]"
        >
          Open in {toolName}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss clipboard suggestion"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function getDetectedToolName(toolId: string): string {
  return getToolById(toolId)?.name ?? toolId;
}
