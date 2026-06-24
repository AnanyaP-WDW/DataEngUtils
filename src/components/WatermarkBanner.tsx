import { useLicense } from "../lib/license-context";

export function WatermarkBanner() {
  const { state } = useLicense();

  if (state.licensed) return null;

  return (
    <div className="rounded-md border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-[13px] text-[var(--warning)] shadow-sm">
      Free trial: output file is unmodified. Purchase a license to remove this
      notice.
    </div>
  );
}
