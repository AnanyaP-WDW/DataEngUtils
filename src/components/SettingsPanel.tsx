import type { ThemeMode } from "../lib/settings";
import { VERSION_LABEL } from "../lib/version";

const LANDING_URL = "https://dataengutils.com/";
const REPO_URL = "https://github.com/AnanyaP-WDW/DataEngUtils";
const COMMERCIAL_URL = `${REPO_URL}/blob/main/COMMERCIAL.md`;
const CONSULTING_URL = "https://ananyapathak.xyz/consulting?ref=dataengutils";
const TEAMPOCKET_URL = "https://teampocket.ananyapathak.xyz/";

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
            <h3 className="mb-2 text-sm font-medium text-[var(--text-primary)]">
              Defaults
            </h3>
            <p className="text-sm text-[var(--text-muted)]">
              Default SQL dialect, indentation, and other tool preferences will
              live here.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-medium text-[var(--text-primary)]">
              About
            </h3>
            <p className="text-sm text-[var(--text-muted)]">
              DataEngUtils {VERSION_LABEL}
            </p>
            <p className="text-sm text-[var(--text-muted)]">
              Dual-licensed under{" "}
              <a
                href={`${REPO_URL}/blob/main/LICENSE`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                GNU AGPL-3.0
              </a>{" "}
              and a{" "}
              <a
                href={COMMERCIAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                Commercial License
              </a>{" "}
              (for organizations hosting on internal or external domains without
              AGPL-3.0 obligations). Built by{" "}
              <a
                href={TEAMPOCKET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                TeamPocket
              </a>
              .
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-sm">
              <a
                href={LANDING_URL}
                target="_blank"
                rel="noopener"
                className="text-[var(--accent)] hover:underline"
              >
                Website ↗
              </a>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                Source Code ↗
              </a>
              <a
                href={COMMERCIAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                Commercial License ↗
              </a>
              <a
                href={CONSULTING_URL}
                target="_blank"
                rel="noopener"
                className="text-[var(--accent)] hover:underline"
              >
                Consulting ↗
              </a>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
