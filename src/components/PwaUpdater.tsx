import { useEffect, useRef } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { VERSION_LABEL } from "../lib/version";

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** Shows a small prompt when a new version has been precached. */
export function PwaUpdater() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration ?? null;
    },
  });

  useEffect(() => {
    const checkForUpdate = () => {
      if (document.visibilityState === "visible") {
        void registrationRef.current?.update().catch(() => {});
      }
    };

    const intervalId = window.setInterval(
      checkForUpdate,
      UPDATE_CHECK_INTERVAL_MS,
    );
    document.addEventListener("visibilitychange", checkForUpdate);
    window.addEventListener("online", checkForUpdate);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", checkForUpdate);
      window.removeEventListener("online", checkForUpdate);
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-40 flex flex-col gap-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-4 py-3 text-sm shadow-[var(--shadow)] sm:left-auto sm:w-[22rem] sm:flex-row sm:items-center"
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium text-[var(--text-primary)]">
          A new version is available.
        </p>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          You're on {VERSION_LABEL}.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="flex-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] sm:flex-none"
        >
          Update now
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          className="flex-1 rounded-md px-2 py-1.5 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] sm:flex-none"
        >
          Later
        </button>
      </div>
    </div>
  );
}
