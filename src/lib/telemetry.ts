/** Cookieless product events sent through the opt-in Plausible script. */
export type TelemetryEvent =
  | "Tool Opened"
  | "Engine Run"
  | "Engine Error"
  | "File Exported"
  | "Sample Loaded"
  | "Tool Time";

export type DurationBucket = "0-10s" | "10-30s" | "30-60s" | "1-5m" | "5m+";

type Props = Record<string, string | number | boolean>;

export function isAnalyticsEnabled(): boolean {
  return Boolean(
    import.meta.env.VITE_PLAUSIBLE_DOMAIN &&
      import.meta.env.VITE_PLAUSIBLE_SCRIPT_URL,
  );
}

export function durationBucket(ms: number): DurationBucket {
  if (ms < 10_000) return "0-10s";
  if (ms < 30_000) return "10-30s";
  if (ms < 60_000) return "30-60s";
  if (ms < 5 * 60_000) return "1-5m";
  return "5m+";
}

function analytics(): Window["plausible"] | null {
  if (typeof window === "undefined" || typeof window.plausible !== "function") {
    return null;
  }
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  if (
    nav?.doNotTrack === "1" ||
    (nav as (Navigator & { globalPrivacyControl?: boolean }) | undefined)
      ?.globalPrivacyControl
  ) {
    return null;
  }
  return window.plausible;
}

function propsWithBuild(props?: Props): Props {
  const build = import.meta.env.VITE_BUILD_SHA;
  return { ...props, ...(build ? { v: build.slice(0, 7) } : {}) };
}

/**
 * Props must be ids, codes or durations. Never pass file names, column names,
 * SQL, error messages, or user data.
 */
export function track(event: TelemetryEvent, props?: Props): void {
  const plausible = analytics();
  if (!plausible) return;
  plausible(event, { props: propsWithBuild(props) });
}

/** Beacon variant for page-hide, where the script's XHR can be cancelled. */
export function trackBeacon(event: TelemetryEvent, props?: Props): void {
  const plausible = analytics();
  if (!plausible) return;

  const domain = import.meta.env.VITE_PLAUSIBLE_DOMAIN;
  const endpoint = import.meta.env.VITE_PLAUSIBLE_API_URL;
  if (!domain || !endpoint) return;
  if (window.location.hostname !== domain) return;

  const payload = {
    n: event,
    u: window.location.href,
    d: domain,
    p: propsWithBuild(props),
    h: 1,
  };
  const body = new Blob([JSON.stringify(payload)], { type: "application/json" });
  if (
    typeof navigator.sendBeacon !== "function" ||
    !navigator.sendBeacon(endpoint, body)
  ) {
    plausible(event, { props: propsWithBuild(props) });
  }
}
