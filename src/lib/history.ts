import { LazyStore } from "@tauri-apps/plugin-store";

const store = new LazyStore("history.json");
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
