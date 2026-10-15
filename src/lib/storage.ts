/**
 * Web storage layer. Replaces `@tauri-apps/plugin-store` so the app runs
 * entirely in a browser: values live in `localStorage` under a per-file prefix.
 *
 * ponytail: falls back to an in-memory map when `localStorage` is unavailable
 * (Vitest runs in node), so import-time store construction and tests keep
 * working without a DOM shim.
 */
const memory = new Map<string, string>();

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readRaw(fullKey: string): string | null {
  const storage = browserStorage();
  return storage ? storage.getItem(fullKey) : (memory.get(fullKey) ?? null);
}

function writeRaw(fullKey: string, value: string): void {
  const storage = browserStorage();
  if (storage) storage.setItem(fullKey, value);
  else memory.set(fullKey, value);
}

/** Minimal drop-in for the Tauri `LazyStore` API used by this app. */
export class LazyStore {
  constructor(private readonly filename: string) {}

  private fullKey(key: string): string {
    return `dataengutils:${this.filename}:${key}`;
  }

  async get<T>(key: string): Promise<T | undefined> {
    const raw = readRaw(this.fullKey(key));
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    writeRaw(this.fullKey(key), JSON.stringify(value));
  }

  async save(): Promise<void> {
    // localStorage writes are synchronous; nothing to flush.
  }
}
