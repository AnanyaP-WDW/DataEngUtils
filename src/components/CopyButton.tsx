import { useState } from "react";
import { useLicense } from "../lib/license-context";

interface CopyButtonProps {
  text: string;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export function CopyButton({
  text,
  label = "Copy Output",
  disabled = false,
  className = "",
}: CopyButtonProps) {
  const { copyOutput } = useLicense();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!text || disabled) return;
    await copyOutput(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      disabled={disabled || !text}
      className={`rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {copied ? "Copied!" : label}
    </button>
  );
}
