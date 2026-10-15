import { useRegisterSW } from "virtual:pwa-register/react";

/** Shows a small prompt when a new version has been precached. */
export function PwaUpdater() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-[70] flex items-center gap-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 py-3 text-sm shadow-[var(--shadow)]"
    >
      <span className="text-[var(--text-secondary)]">A new version is available.</span>
      <button
        type="button"
        onClick={() => void updateServiceWorker(true)}
        className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
      >
        Reload
      </button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="rounded-md px-2 py-1.5 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
      >
        Dismiss
      </button>
    </div>
  );
}
