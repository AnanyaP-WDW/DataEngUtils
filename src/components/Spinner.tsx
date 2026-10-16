/** Tiny inline spinner for busy states. */
export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-3.5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)] ${className}`}
    />
  );
}

/** Busy line with a spinner, used for tool load / parse / query. */
export function Busy({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
      <Spinner />
      {label}
    </p>
  );
}
