import { useEffect } from "react";

interface InstallHintsProps {
  open: boolean;
  onClose: () => void;
}

export function InstallHints({ open: isOpen, onClose }: InstallHintsProps) {
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20 p-6 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-hints-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-[26rem] rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 py-5 shadow-[var(--shadow)]"
      >
        <h2
          id="install-hints-title"
          className="text-[13px] font-semibold leading-snug text-[var(--text-primary)]"
        >
          First launch — disable Gatekeeper prompt
        </h2>
        <p className="mt-2 text-[13px] leading-snug text-[var(--text-secondary)]">
          On the first open, macOS shows{" "}
          <span className="font-medium">
            &ldquo;DataEngUtils cannot be opened because the developer cannot be
            verified.&rdquo;
          </span>{" "}
          This is expected: the app is ad-hoc signed (no Apple Developer ID), not
          unsafe.
        </p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[13px] leading-snug text-[var(--text-secondary)]">
          <li>
            If the <span className="font-medium">DMG</span> reports it is
            &ldquo;damaged&rdquo; when first opened,{" "}
            <span className="font-medium">right-click</span> the DMG in Finder and
            choose <span className="font-medium">Open</span> — this is the same
            one-time bypass Gatekeeper applies to the download.
          </li>
          <li>
            If the app itself shows the developer-verification prompt, in Finder{" "}
            <span className="font-medium">right-click</span> DataEngUtils.app and
            choose <span className="font-medium">Open</span>, then click{" "}
            <span className="font-medium">Open</span> again.
          </li>
          <li>
            It now launches normally. No repeats — these are one-time steps.
          </li>
        </ol>
        <div className="mt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-full rounded-[6px] bg-[var(--accent)] px-2.5 text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-hover)]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}