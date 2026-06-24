interface ToolHistoryProps {
  history: string[];
  onSelect: (value: string) => void;
}

export function ToolHistory({ history, onSelect }: ToolHistoryProps) {
  if (history.length === 0) return null;

  return (
    <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
      Recent
      <select
        defaultValue=""
        onChange={(event) => {
          if (event.target.value) {
            onSelect(event.target.value);
            event.target.value = "";
          }
        }}
        className="max-w-[220px] rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1 text-[var(--text-primary)]"
      >
        <option value="">Select recent input...</option>
        {history.map((entry, index) => (
          <option key={`${index}-${entry.slice(0, 24)}`} value={entry}>
            {entry.length > 48 ? `${entry.slice(0, 48)}…` : entry}
          </option>
        ))}
      </select>
    </label>
  );
}
