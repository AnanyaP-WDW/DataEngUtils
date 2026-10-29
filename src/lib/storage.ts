/**
 * Web storage layer: values live under a per-file prefix in `localStorage`, or
 * in `sessionStorage` for data that must not outlive the tab.
 *
 * ponytail: falls back to an in-memory map when Web Storage is unavailable
 * (Vitest runs in node), so import-time store construction and tests keep
 * working without a DOM shim.
 */
type StoreKind = "local" | "session";

const memory = new Map<string, string>();

function browserStorage(kind: StoreKind): Storage | null {
  try {
    const storage = kind === "session" ? sessionStorage : localStorage;
    return typeof storage === "undefined" ? null : storage;
  } catch {
    return null;
  }
}

function memoryKey(kind: StoreKind, fullKey: string): string {
  return `${kind}:${fullKey}`;
}

function readRaw(kind: StoreKind, fullKey: string): string | null {
  const storage = browserStorage(kind);
  return storage
    ? storage.getItem(fullKey)
    : (memory.get(memoryKey(kind, fullKey)) ?? null);
}

function writeRaw(kind: StoreKind, fullKey: string, value: string): void {
  const storage = browserStorage(kind);
  if (storage) storage.setItem(fullKey, value);
  else memory.set(memoryKey(kind, fullKey), value);
}

/** Async key/value store backed by `localStorage` or `sessionStorage`. */
export class LazyStore {
  constructor(
    private readonly filename: string,
    private readonly kind: StoreKind = "local",
  ) {}

  private fullKey(key: string): string {
    return `dataengutils:${this.filename}:${key}`;
  }

  async get<T>(key: string): Promise<T | undefined> {
    const raw = readRaw(this.kind, this.fullKey(key));
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    writeRaw(this.kind, this.fullKey(key), JSON.stringify(value));
  }

  async save(): Promise<void> {
    // Web Storage writes are synchronous; nothing to flush.
  }
}
