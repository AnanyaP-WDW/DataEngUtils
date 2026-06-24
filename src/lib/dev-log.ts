import { invoke as tauriInvoke } from "@tauri-apps/api/core";

export type DevLogLevel = "debug" | "info" | "warn" | "error";

function isDev(): boolean {
  return import.meta.env.DEV;
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Bridge a frontend log line to the Rust terminal (dev builds only). */
async function bridgeToTerminal(
  scope: string,
  level: DevLogLevel,
  message: string,
  detail?: string,
): Promise<void> {
  if (!isDev()) return;
  try {
    await tauriInvoke("dev_log_frontend", { scope, level, message, detail: detail ?? null });
  } catch {
    // Vitest / non-Tauri context — console output is enough.
  }
}

/** Dev-only log. Mirrors to the `npm run tauri dev` terminal via Rust. */
export function devLog(scope: string, message: string, data?: unknown): void {
  if (!isDev()) return;
  const detail = data === undefined ? undefined : safeStringify(data);
  if (detail !== undefined) console.debug(`[dataengutils:${scope}]`, message, data);
  else console.debug(`[dataengutils:${scope}]`, message);
  void bridgeToTerminal(scope, "debug", message, detail);
}

/** Dev-only error log. Mirrors to the Rust terminal. */
export function devLogError(scope: string, message: string, detail?: unknown): void {
  if (!isDev()) return;
  const detailStr = detail === undefined ? undefined : safeStringify(detail);
  console.error(`[dataengutils:${scope}]`, message, detail ?? "");
  void bridgeToTerminal(scope, "error", message, detailStr);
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

/**
 * Wraps `invoke()` with dev-only start / success / failure logging.
 * Failures are re-thrown so callers can still handle them.
 */
export async function invokeWithDevLog<T>(
  command: string,
  args: Record<string, unknown>,
  scope: string,
): Promise<T> {
  devLog(scope, `→ ${command}`, args);
  try {
    const result = await tauriInvoke<T>(command, args);
    devLog(scope, `✓ ${command}`);
    return result;
  } catch (err) {
    const message = formatInvokeError(err, `${command} failed`);
    devLogError(scope, `✗ ${command}`, message);
    throw err;
  }
}
