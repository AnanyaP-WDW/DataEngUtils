import { useEffect } from "react";
import { PRICING_URL } from "../lib/license/constants";

interface LicenseModalProps {
  open: boolean;
  onClose: () => void;
  onManageLicense: () => void;
}

export function LicenseModal({
  open: isOpen,
  onClose,
  onManageLicense,
}: LicenseModalProps) {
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

  const manageLicense = () => {
    onManageLicense();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20 p-6 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="license-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-[21rem] rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 py-5 shadow-[var(--shadow)]"
      >
        <div className="text-center">
          <h2
            id="license-modal-title"
            className="text-[13px] font-semibold leading-snug text-[var(--text-primary)]"
          >
            You are using the demo version of DataEngUtils.
          </h2>
          <p className="mt-2.5 text-[13px] leading-snug text-[var(--text-secondary)]">
            Please consider buying a license to unlock all features.
          </p>
          <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]">
            30-day money back guarantee. No question asked.
          </p>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={manageLicense}
              className="h-7 rounded-[6px] border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Manage License
            </button>
            <a
              href={PRICING_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-7 items-center justify-center rounded-[6px] bg-[var(--accent)] px-2.5 text-[13px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-hover)]"
            >
              Buy License ↗
            </a>
          </div>
          <a
            href={PRICING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-7 w-full items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            Restore Purchase
          </a>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-full rounded-[6px] px-2.5 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
