import { LazyStore } from "./storage";

// Recent inputs can contain JWTs, connection strings, or customer data. Keep
// them for the tab only; older builds persisted them in localStorage.
const store = new LazyStore("history.json", "session");
const LEGACY_KEY = "dataengutils:history.json:inputs";

if (typeof localStorage !== "undefined") {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // Storage can be unavailable (private mode); nothing to purge.
  }
}

const MAX_ENTRIES = 10;

export async function getToolHistory(toolId: string): Promise<string[]> {
  const all = await store.get<Record<string, string[]>>("inputs");
  return all?.[toolId] ?? [];
}

export async function recordToolInput(toolId: string, input: string): Promise<void> {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length < 3) return;

  const all = (await store.get<Record<string, string[]>>("inputs")) ?? {};
  const current = all[toolId] ?? [];
  const next = [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, MAX_ENTRIES);
  all[toolId] = next;
  await store.set("inputs", all);
  await store.save();
}
