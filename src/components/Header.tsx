import { AppLogo } from "./AppLogo";
import type { ThemeMode } from "../lib/settings";

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  theme,
  onToggleTheme,
  onOpenSettings,
}: HeaderProps) {
  const themeLabel =
    theme === "system" ? "System" : theme === "dark" ? "Light" : "Dark";

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-sidebar)] px-4 pl-20 backdrop-blur-xl">
      <div className="flex items-center justify-start gap-2 select-none">
        <AppLogo className="size-[18px] shrink-0 drop-shadow-[0_0.5px_1px_rgba(0,0,0,0.12)] dark:drop-shadow-[0_0.5px_1px_rgba(0,0,0,0.35)]" />
        <h1 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          DataEngUtils
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="relative w-56">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--text-muted)]"
          >
            ⌕
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search tools..."
            className="h-7 w-full rounded-full border border-transparent bg-[var(--control-search)] py-1 pl-7 pr-3 text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:shadow-[var(--focus-ring)]"
          />
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          className="h-7 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          {themeLabel}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="h-7 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          Settings
        </button>
      </div>
    </header>
  );
}
