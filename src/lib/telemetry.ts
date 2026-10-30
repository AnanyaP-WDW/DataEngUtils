/** Cookieless product events sent through the Plausible script. */
export type TelemetryEvent =
  | "Tool Opened"
  | "Engine Run"
  | "Engine Error"
  | "File Exported"
  | "Licence Activated"
  | "Licence Failed";

type Props = Record<string, string | number | boolean>;

/**
 * Props must be ids, codes or durations. Never pass file names, column names,
 * SQL, error messages, emails or licence keys.
 */
export function track(event: TelemetryEvent, props?: Props): void {
  if (typeof window === "undefined" || !window.plausible) return;

  const nav = typeof navigator === "undefined" ? undefined : navigator;
  if (
    nav?.doNotTrack === "1" ||
    (nav as (Navigator & { globalPrivacyControl?: boolean }) | undefined)
      ?.globalPrivacyControl
  ) {
    return;
  }

  const build = import.meta.env.VITE_BUILD_SHA;
  window.plausible(event, {
    props: { ...props, ...(build ? { v: build.slice(0, 7) } : {}) },
  });
}
