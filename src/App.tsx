import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppLogo } from "./components/AppLogo";
import { Header } from "./components/Header";
import { ClipboardBanner, getDetectedToolName } from "./components/ClipboardBanner";
import { InstallHints } from "./components/InstallHints";
import { LicenseNudge } from "./components/LicenseNudge";
import { SettingsPanel } from "./components/SettingsPanel";
import { Sidebar } from "./components/Sidebar";
import { LicenseProvider, useLicense } from "./lib/license-context";
import {
  clipboardFingerprint,
  detectClipboardContent,
  readClipboardText,
  type ClipboardDetection,
} from "./lib/clipboard";
import { useGlobalShortcut } from "./hooks/useGlobalShortcut";
import {
  applyTheme,
  loadSettings,
  saveSettings,
  type ResolvedThemeMode,
  type ThemeMode,
} from "./lib/settings";
import { getToolComponent } from "./lib/tool-registry";
import { filterTools, getToolById } from "./lib/tools";

function AppShell() {
  const { state: licenseState } = useLicense();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [pendingInput, setPendingInput] = useState<string | undefined>();
  const [theme, setTheme] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedThemeMode>("dark");
  const [splitPaneRatio, setSplitPaneRatio] = useState(0.5);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [installHintsOpen, setInstallHintsOpen] = useState(false);
  const [clipboardDetection, setClipboardDetection] =
    useState<ClipboardDetection | null>(null);
  const dismissedFingerprint = useRef<string | null>(null);

  const scanClipboard = useCallback(async () => {
    const text = await readClipboardText();
    const detection = detectClipboardContent(text);
    if (!detection) {
      setClipboardDetection(null);
      return;
    }
    if (dismissedFingerprint.current === clipboardFingerprint(detection.content)) {
      return;
    }
    setClipboardDetection(detection);
  }, []);

  useGlobalShortcut(() => {
    void scanClipboard();
  });

  useEffect(() => {
    void (async () => {
      const settings = await loadSettings();
      setTheme(settings.theme);
      setSplitPaneRatio(settings.splitPaneRatio);
      setResolvedTheme(applyTheme(settings.theme));
      setReady(true);

      if (!settings.installHintsSeen) {
        setInstallHintsOpen(true);
        void saveSettings({ installHintsSeen: true });
      }

      await scanClipboard();
    })();
  }, [scanClipboard]);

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
    setActiveToolId(toolId);
    setPendingInput(undefined);
  }, []);

  const openDetectedTool = useCallback(() => {
    if (!clipboardDetection) return;
    setActiveToolId(clipboardDetection.toolId);
    setPendingInput(clipboardDetection.content);
    setClipboardDetection(null);
  }, [clipboardDetection]);

  const dismissDetection = useCallback(() => {
    if (clipboardDetection) {
      dismissedFingerprint.current = clipboardFingerprint(clipboardDetection.content);
    }
    setClipboardDetection(null);
  }, [clipboardDetection]);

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
      />

      {clipboardDetection && (
        <ClipboardBanner
          label={clipboardDetection.label}
          toolName={getDetectedToolName(clipboardDetection.toolId)}
          onOpen={openDetectedTool}
          onDismiss={dismissDetection}
        />
      )}

      <div className="flex min-h-0 flex-1 bg-[var(--bg-app)]">
        <Sidebar
          tools={filteredTools}
          activeToolId={activeToolId}
          licensed={licenseState.licensed}
          onSelectTool={handleSelectTool}
        />

        <main className="min-w-0 flex-1 bg-[var(--bg-panel)]">
          {ActiveToolComponent && activeTool ? (
            <ActiveToolComponent
              key={`${activeToolId}:${pendingInput ?? ""}`}
              theme={resolvedTheme}
              splitPaneRatio={splitPaneRatio}
              onSplitPaneRatioChange={handleSplitPaneRatioChange}
              initialInput={pendingInput}
            />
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
                  Offline-first data engineering utilities
                </p>
              </div>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Search a tool above, or pick one from the sidebar.
              </p>
            </div>
          )}
        </main>
      </div>

      <SettingsPanel
        open={settingsOpen}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onThemeChange={(nextTheme) => void handleThemeChange(nextTheme)}
      />
      <LicenseNudge onManageLicense={() => setSettingsOpen(true)} />
      <InstallHints open={installHintsOpen} onClose={() => setInstallHintsOpen(false)} />
    </div>
  );
}

function App() {
  return (
    <LicenseProvider>
      <AppShell />
    </LicenseProvider>
  );
}

export default App;
