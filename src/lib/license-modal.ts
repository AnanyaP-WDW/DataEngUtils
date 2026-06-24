import type { LicenseModalReason } from "./license-context";

export function shouldOpenLicenseModal(licensed: boolean): boolean {
  return !licensed;
}

export function resolveLicenseModalOpen(
  licensed: boolean,
  reason: LicenseModalReason | null,
): boolean {
  return shouldOpenLicenseModal(licensed) && reason !== null;
}
