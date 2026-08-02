import { LazyStore } from "@tauri-apps/plugin-store";

export type ResolvedThemeMode = "light" | "dark";
export type ThemeMode = ResolvedThemeMode | "system";

export interface AppSettings {
  theme: ThemeMode;
  splitPaneRatio: number;
  defaultSqlDialect: string;
  installHintsSeen: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  splitPaneRatio: 0.5,
  defaultSqlDialect: "postgresql",
  installHintsSeen: false,
};

const store = new LazyStore("settings.json");

export async function loadSettings(): Promise<AppSettings> {
  const stored = await store.get<Partial<AppSettings>>("app");
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function saveSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
  const current = await loadSettings();
  const next = { ...current, ...settings };
  await store.set("app", next);
  await store.save();
  return next;
}

export function getSystemTheme(): ResolvedThemeMode {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function resolveTheme(theme: ThemeMode): ResolvedThemeMode {
  return theme === "system" ? getSystemTheme() : theme;
}

export function applyTheme(theme: ThemeMode): ResolvedThemeMode {
  const resolvedTheme = resolveTheme(theme);
  document.documentElement.dataset.theme = resolvedTheme;
  document.documentElement.dataset.themePreference = theme;
  return resolvedTheme;
}
