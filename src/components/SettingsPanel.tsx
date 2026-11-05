import { useCallback, useEffect, useState } from "react";
import { PRICING_URL } from "../lib/license/constants";
import { DEV_LICENSE_RESET_CLICKS } from "../lib/dev-reset";
import { useLicense } from "../lib/license-context";
import type { ThemeMode } from "../lib/settings";
import { VERSION_LABEL } from "../lib/version";

interface SettingsPanelProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
  onThemeChange: (theme: ThemeMode) => void;
}

export function SettingsPanel({
  open: isOpen,
  theme,
  onClose,
  onThemeChange,
}: SettingsPanelProps) {
  const { state, activate, resetTrial } = useLicense();
  const [licenseKey, setLicenseKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);
  const [devClickCount, setDevClickCount] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setDevClickCount(0);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // QA affordance only. It wipes the licence, so it must not ship.
      if (!import.meta.env.DEV) return;
      if (
        isOpen &&
        event.metaKey &&
        event.shiftKey &&
        event.altKey &&
        event.key.toLowerCase() === "r"
      ) {
        event.preventDefault();
        void resetTrial();
        setLicenseKey("");
        setError(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, resetTrial]);

  const handleActivate = useCallback(async () => {
    setActivating(true);
    setError(null);
    try {
      await activate(licenseKey);
      setLicenseKey("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Activation failed.");
    } finally {
      setActivating(false);
    }
  }, [activate, licenseKey]);

  const handleLicenseHeadingClick = () => {
    if (!import.meta.env.DEV) return;
    const next = devClickCount + 1;
    setDevClickCount(next);
    if (next >= DEV_LICENSE_RESET_CLICKS) {
      void resetTrial();
      setDevClickCount(0);
      setLicenseKey("");
      setError(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <button
        type="button"
        aria-label="Close settings"
        className="flex-1"
        onClick={onClose}
      />
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[var(--border)] bg-[var(--bg-panel)] shadow-[var(--shadow)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-base font-semibold">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            Close
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-4">
          <section>
            <h3 className="mb-2 text-sm font-medium text-[var(--text-primary)]">
              Appearance
            </h3>
            <label className="flex flex-col gap-1 text-sm text-[var(--text-secondary)]">
              Theme
              <select
                value={theme}
                onChange={(event) =>
                  onThemeChange(event.target.value as ThemeMode)
                }
                className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
              >
                <option value="system">System</option>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>
          </section>

          <section>
            <h3
              className="mb-2 cursor-default text-sm font-medium text-[var(--text-primary)]"
              onClick={handleLicenseHeadingClick}
            >
              License
            </h3>

            {state.licensed ? (
              <div className="rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm">
                <p className="font-medium text-[var(--success)]">Activated</p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  {state.licenseEmail} ({state.licenseType})
                </p>
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Copy actions: {state.copyCount}
                </p>
              </div>
            ) : (
              <>
                <p className="text-sm text-[var(--text-muted)]">
                  Enter your license key for offline activation. Copy actions:{" "}
                  {state.copyCount}
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <textarea
                    value={licenseKey}
                    onChange={(event) => setLicenseKey(event.target.value)}
                    placeholder="Paste license key..."
                    rows={3}
                    spellCheck={false}
                    className="min-w-0 flex-1 resize-y rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={activating || !licenseKey.trim()}
                    onClick={() => void handleActivate()}
                    className="shrink-0 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  >
                    Activate
                  </button>
                </div>
                {error && (
                  <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>
                )}
                <a
                  href={PRICING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block text-sm text-[var(--accent)] hover:underline"
                >
                  Purchase a License →
                </a>
              </>
            )}
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium text-[var(--text-primary)]">
              Defaults
            </h3>
            <p className="text-sm text-[var(--text-muted)]">
              Default SQL dialect, indentation, and other tool preferences will
              live here.
            </p>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium text-[var(--text-primary)]">
              About
            </h3>
            <p className="text-sm text-[var(--text-muted)]">
              DataEngUtils {VERSION_LABEL}
            </p>
          </section>
        </div>
      </aside>
    </div>
  );
}
