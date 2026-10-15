export type DevLogLevel = "debug" | "info" | "warn" | "error";

function isDev(): boolean {
  return import.meta.env.DEV;
}

/** Dev-only log. Console output only — the app is fully client-side. */
export function devLog(scope: string, message: string, data?: unknown): void {
  if (!isDev()) return;
  if (data !== undefined) console.debug(`[dataengutils:${scope}]`, message, data);
  else console.debug(`[dataengutils:${scope}]`, message);
}

/** Dev-only error log. Console output only. */
export function devLogError(scope: string, message: string, detail?: unknown): void {
  if (!isDev()) return;
  console.error(`[dataengutils:${scope}]`, message, detail ?? "");
}

/**
 * Tauri `invoke()` rejects with a plain string (Rust `Err(String)`), not an Error.
 * Use this everywhere a command failure is shown to the user or logged.
 */
export function formatInvokeError(err: unknown, fallback = "Operation failed"): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  try {
    const serialized = JSON.stringify(err);
    return serialized === undefined ? fallback : serialized;
  } catch {
    return fallback;
  }
}
