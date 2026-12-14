import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { AppLogo } from "./components/AppLogo";
import { Header } from "./components/Header";
import { PwaUpdater } from "./components/PwaUpdater";
import { SettingsPanel } from "./components/SettingsPanel";
import { Sidebar } from "./components/Sidebar";
import { useToolTimeTelemetry } from "./hooks/useToolTimeTelemetry";
import {
  applyTheme,
  loadSettings,
  saveSettings,
  type ResolvedThemeMode,
  type ThemeMode,
} from "./lib/settings";
import { isAnalyticsEnabled, track } from "./lib/telemetry";
import { getToolComponent } from "./lib/tool-registry";
import { filterTools, getToolById } from "./lib/tools";
import { VERSION_LABEL } from "./lib/version";

const LANDING_URL = "https://dataengutils.com/";
const REPO_URL = "https://github.com/AnanyaP-WDW/DataEngUtils";
const ISSUES_URL = `${REPO_URL}/issues/new/choose`;
const COMMERCIAL_URL = `${REPO_URL}/blob/main/COMMERCIAL.md`;
const CONSULTING_URL = "https://ananyapathak.xyz/consulting?ref=dataengutils";
const TEAMPOCKET_URL = "https://teampocket.ananyapathak.xyz/";

const HOME_SAMPLE_SHORTCUTS: { toolId: string; label: string }[] = [
  { toolId: "parquet-query", label: "Query Parquet" },
  { toolId: "parquet-data-profiler", label: "Profile Parquet" },
  { toolId: "parquet-file-repair", label: "Repair Parquet" },
  { toolId: "avro-file-inspector", label: "Inspect Avro" },
];

function App() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [pendingInput, setPendingInput] = useState<string | undefined>();
  const [autoLoadSample, setAutoLoadSample] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedThemeMode>("dark");
  const [splitPaneRatio, setSplitPaneRatio] = useState(0.5);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const analyticsEnabled = isAnalyticsEnabled();

  useToolTimeTelemetry(activeToolId);

  useEffect(() => {
    try {
      localStorage.removeItem("dataengutils:license.json:state");
    } catch {
      // Ignore storage access restrictions.
    }

    void (async () => {
      const settings = await loadSettings();
      setTheme(settings.theme);
      setSplitPaneRatio(settings.splitPaneRatio);
      setResolvedTheme(applyTheme(settings.theme));
      setReady(true);
    })();
  }, []);

  const filteredTools = useMemo(
    () => filterTools(searchQuery),
    [searchQuery],
  );

  useEffect(() => {
    if (activeToolId !== null && !filteredTools.some((tool) => tool.id === activeToolId)) {
      setActiveToolId(null);
    }
  }, [activeToolId, filteredTools]);

  const activeTool = activeToolId ? getToolById(activeToolId) : undefined;
  const ActiveToolComponent = activeToolId ? getToolComponent(activeToolId) : undefined;

  useEffect(() => {
    if (theme !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = () => {
      setResolvedTheme(applyTheme("system"));
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, [theme]);

  const handleThemeChange = useCallback(async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    setResolvedTheme(applyTheme(nextTheme));
    await saveSettings({ theme: nextTheme });
  }, []);

  const handleToggleTheme = useCallback(() => {
    void handleThemeChange(resolvedTheme === "dark" ? "light" : "dark");
  }, [handleThemeChange, resolvedTheme]);

  const handleSplitPaneRatioChange = useCallback((ratio: number) => {
    setSplitPaneRatio(ratio);
  }, []);

  const handleSelectTool = useCallback((toolId: string) => {
    track("Tool Opened", { tool: toolId });
    setActiveToolId(toolId);
    setPendingInput(undefined);
    setAutoLoadSample(false);
  }, []);

  const handleTrySample = useCallback((toolId: string) => {
    track("Tool Opened", { tool: toolId });
    setActiveToolId(toolId);
    setPendingInput(undefined);
    setAutoLoadSample(true);
  }, []);

  const handleGoHome = useCallback(() => {
    setActiveToolId(null);
    setPendingInput(undefined);
    setAutoLoadSample(false);
    setSearchQuery("");
    setSidebarOpen(false);
  }, []);

  if (!ready) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg-app)] text-sm text-[var(--text-muted)]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="isolate flex h-full min-h-0 flex-col bg-[var(--bg-app)]">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleSidebar={() => setSidebarOpen((value) => !value)}
        onGoHome={handleGoHome}
      />

      <div className="flex min-h-0 flex-1 bg-[var(--bg-app)]">
        <Sidebar
          tools={filteredTools}
          activeToolId={activeToolId}
          onSelectTool={handleSelectTool}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="min-w-0 flex-1 bg-[var(--bg-panel)]">
          {ActiveToolComponent && activeTool ? (
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center p-6 text-sm text-[var(--text-muted)]">
                  Loading tool…
                </div>
              }
            >
              <ActiveToolComponent
                key={`${activeToolId}:${pendingInput ?? ""}:${autoLoadSample ? "sample" : ""}`}
                theme={resolvedTheme}
                splitPaneRatio={splitPaneRatio}
                onSplitPaneRatioChange={handleSplitPaneRatioChange}
                initialInput={pendingInput}
                autoLoadSample={autoLoadSample}
              />
            </Suspense>
          ) : searchQuery ? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-[var(--text-muted)]">
              No tools matched{" "}
              <span className="font-medium text-[var(--text-secondary)]">&ldquo;{searchQuery}&rdquo;</span>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
              <AppLogo className="size-10 drop-shadow-[0_0.5px_1px_rgba(0,0,0,0.12)] dark:drop-shadow-[0_0.5px_1px_rgba(0,0,0,0.35)]" />
              <div className="flex flex-col items-center gap-1">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  DataEngUtils
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  Runs 100% in your browser. Your files never leave your device.
                </p>
              </div>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Search a tool above, or pick one from the sidebar.
              </p>
              <div className="mt-3 flex flex-col items-center gap-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Or jump in with a bundled sample file:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {HOME_SAMPLE_SHORTCUTS.map((shortcut) => (
                    <button
                      key={shortcut.toolId}
                      type="button"
                      onClick={() => handleTrySample(shortcut.toolId)}
                      className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-[background-color,border-color] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      {shortcut.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                <a
                  href={LANDING_URL}
                  target="_blank"
                  rel="noopener"
                  className="underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)]"
                >
                  dataengutils.com ↗
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener"
                  className="underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)]"
                >
                  GitHub ↗
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href={ISSUES_URL}
                  target="_blank"
                  rel="noopener"
                  className="underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)]"
                >
                  Report bug / Request tool ↗
                </a>
              </div>
            </div>
          )}
        </main>
      </div>

      <footer className="flex h-7 shrink-0 items-center justify-center gap-1.5 border-t border-[var(--border)] bg-[var(--bg-app)] px-3 text-[11px] text-[var(--text-muted)]">
        <svg
          viewBox="0 0 16 16"
          className="h-3 w-3 shrink-0"
          aria-hidden="true"
          fill="none"
        >
          <path
            d="M8 1.75 3.25 3.5v4.25c0 3.1 2.03 5.72 4.75 6.5 2.72-.78 4.75-3.4 4.75-6.5V3.5L8 1.75Z"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="m5.9 8.1 1.45 1.45 2.75-2.9"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="truncate">
          <span className="sm:hidden">100% client-side</span>
          <span className="hidden sm:inline">
            100% client-side · Files never leave your device
            {analyticsEnabled ? " · Anonymous, cookieless analytics" : ""}
          </span>
        </span>
        <span aria-hidden="true" className="hidden sm:inline">
          ·
        </span>
        <a
          href={LANDING_URL}
          target="_blank"
          rel="noopener"
          className="hidden shrink-0 underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)] sm:inline"
        >
          dataengutils.com
        </a>
        <span aria-hidden="true">·</span>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)]"
        >
          Source (AGPL-3.0)
        </a>
        <span aria-hidden="true">·</span>
        <a
          href={COMMERCIAL_URL}
          target="_blank"
          rel="noreferrer"
          title="Commercial license for hosting on internal or external company domains without AGPL-3.0 obligations"
          className="shrink-0 underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)]"
        >
          Commercial License
        </a>
        <span aria-hidden="true" className="hidden md:inline">
          ·
        </span>
        <a
          href={CONSULTING_URL}
          target="_blank"
          rel="noopener"
          title="DataOps, MLOps & ML engineering consulting"
          className="hidden shrink-0 underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)] md:inline"
        >
          Consulting
        </a>
        <span aria-hidden="true" className="hidden lg:inline">
          ·
        </span>
        <a
          href={TEAMPOCKET_URL}
          target="_blank"
          rel="noopener"
          className="hidden shrink-0 underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)] lg:inline"
        >
          TeamPocket
        </a>
        {analyticsEnabled && (
          <>
            <span aria-hidden="true">·</span>
            <a
              href="https://dataengutils.com/privacy"
              target="_blank"
              rel="noreferrer"
              className="shrink-0 underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--text-secondary)]"
            >
              Privacy
            </a>
          </>
        )}
        <span className="hidden shrink-0 tabular-nums sm:inline" title={`Build ${VERSION_LABEL}`}>
          {VERSION_LABEL}
        </span>
      </footer>

      <SettingsPanel
        open={settingsOpen}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onThemeChange={(nextTheme) => void handleThemeChange(nextTheme)}
      />
      <PwaUpdater />
    </div>
  );
}

export default App;
