import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  activateLicense,
  copyOutputWithLicense,
  getLicenseState,
  maybeCheckRevocation,
  resetTrialState,
  type LicenseState,
} from "./license";

export type LicenseModalReason = "nudge" | "locked";

interface LicenseContextValue {
  state: LicenseState;
  loading: boolean;
  licenseModalOpen: boolean;
  licenseModalReason: LicenseModalReason | null;
  openLicenseModal: (reason: LicenseModalReason) => void;
  closeLicenseModal: () => void;
  activate: (key: string) => Promise<void>;
  copyOutput: (text: string) => Promise<void>;
  resetTrial: () => Promise<void>;
  refresh: () => Promise<void>;
}

const LicenseContext = createContext<LicenseContextValue | null>(null);

export function LicenseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LicenseState | null>(null);
  const [loading, setLoading] = useState(true);
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);
  const [licenseModalReason, setLicenseModalReason] =
    useState<LicenseModalReason | null>(null);

  const licensed = state?.licensed ?? false;

  const refresh = useCallback(async () => {
    const next = await getLicenseState();
    setState(next);
  }, []);

  useEffect(() => {
    void (async () => {
      await refresh();
      await maybeCheckRevocation();
      setLoading(false);
    })();
  }, [refresh]);

  useEffect(() => {
    if (licensed) {
      setLicenseModalOpen(false);
      setLicenseModalReason(null);
    }
  }, [licensed]);

  const closeLicenseModal = useCallback(() => {
    setLicenseModalOpen(false);
    setLicenseModalReason(null);
  }, []);

  const openLicenseModal = useCallback(
    (reason: LicenseModalReason) => {
      if (licensed) return;
      setLicenseModalReason(reason);
      setLicenseModalOpen(true);
    },
    [licensed],
  );

  const activate = useCallback(async (key: string) => {
    const next = await activateLicense(key);
    setState(next);
  }, []);

  const copyOutput = useCallback(
    async (text: string) => {
      if (!text) return;
      const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
      const result = await copyOutputWithLicense(text);
      await writeText(result.copiedText);
      setState(result.state);
      if (result.showNudge) {
        openLicenseModal("nudge");
      }
    },
    [openLicenseModal],
  );

  const resetTrial = useCallback(async () => {
    const next = await resetTrialState();
    setState(next);
    closeLicenseModal();
  }, [closeLicenseModal]);

  const value = useMemo<LicenseContextValue>(
    () => ({
      state: state ?? {
        copyCount: 0,
        licensed: false,
        licenseKey: null,
        licenseEmail: null,
        licenseType: null,
        nudgeDismissedPermanently: false,
        lastRevocationCheck: null,
      },
      loading,
      licenseModalOpen,
      licenseModalReason,
      openLicenseModal,
      closeLicenseModal,
      activate,
      copyOutput,
      resetTrial,
      refresh,
    }),
    [
      activate,
      closeLicenseModal,
      copyOutput,
      licenseModalOpen,
      licenseModalReason,
      loading,
      openLicenseModal,
      refresh,
      resetTrial,
      state,
    ],
  );

  return (
    <LicenseContext.Provider value={value}>{children}</LicenseContext.Provider>
  );
}

export function useLicense(): LicenseContextValue {
  const context = useContext(LicenseContext);
  if (!context) {
    throw new Error("useLicense must be used within LicenseProvider");
  }
  return context;
}
