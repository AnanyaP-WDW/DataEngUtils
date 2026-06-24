import type { ToolErrorInfo } from "../lib/tool-types";

interface ToolErrorProps {
  error: ToolErrorInfo;
}

export function ToolError({ error }: ToolErrorProps) {
  const location =
    error.line !== undefined
      ? ` (line ${error.line}${error.column !== undefined ? `, column ${error.column}` : ""})`
      : "";

  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger)] shadow-sm"
    >
      {error.message}
      {location}
    </div>
  );
}
