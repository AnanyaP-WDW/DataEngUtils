import { useEffect, useRef } from "react";
import { AppLogo } from "./AppLogo";
import type { ThemeMode } from "../lib/settings";

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onToggleSidebar: () => void;
  onGoHome: () => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  theme,
  onToggleTheme,
  onOpenSettings,
  onToggleSidebar,
  onGoHome,
}: HeaderProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const themeLabel =
    theme === "system" ? "System" : theme === "dark" ? "Light" : "Dark";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-sidebar)] px-4 backdrop-blur-xl">
      <div className="flex min-w-0 items-center justify-start gap-2 select-none">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] lg:hidden"
        >
          <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true" fill="none">
            <path
              d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <h1 className="min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            title="Return to home"
            className="-ml-1.5 flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] transition-[background-color] hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)]"
          >
            <AppLogo className="size-[18px] shrink-0 drop-shadow-[0_0.5px_1px_rgba(0,0,0,0.12)] dark:drop-shadow-[0_0.5px_1px_rgba(0,0,0,0.35)]" />
            <span className="truncate">DataEngUtils</span>
          </button>
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="relative w-40 sm:w-56">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--text-muted)]"
          >
            ⌕
          </span>
          <input
            ref={searchRef}
            type="search"
            aria-label="Search tools"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search tools…"
            className="h-7 w-full rounded-full border border-transparent bg-[var(--control-search)] py-1 pl-7 pr-3 text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus-visible:border-[var(--accent)] focus-visible:shadow-[var(--focus-ring)]"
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
