import { useCallback, useEffect, useRef } from "react";
import { useLicense } from "../lib/license-context";
import { isToolLocked } from "../lib/tools";

export function useToolLock(toolId: string) {
  const { state, openLicenseModal } = useLicense();
  const locked = isToolLocked(toolId, state.licensed);
  const openedOnMount = useRef(false);

  const requireUnlock = useCallback((): boolean => {
    if (!locked) return true;
    openLicenseModal("locked");
    return false;
  }, [locked, openLicenseModal]);

  useEffect(() => {
    openedOnMount.current = false;
  }, [toolId]);

  useEffect(() => {
    if (!locked || openedOnMount.current) return;
    openedOnMount.current = true;
    openLicenseModal("locked");
  }, [locked, openLicenseModal, toolId]);

  return { locked, requireUnlock };
}
