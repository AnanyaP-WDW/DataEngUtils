import { useLicense } from "../lib/license-context";
import { LicenseModal } from "./LicenseModal";

interface LicenseNudgeProps {
  onManageLicense: () => void;
}

export function LicenseNudge({ onManageLicense }: LicenseNudgeProps) {
  const { licenseModalOpen, closeLicenseModal } = useLicense();

  return (
    <LicenseModal
      open={licenseModalOpen}
      onClose={closeLicenseModal}
      onManageLicense={onManageLicense}
    />
  );
}
