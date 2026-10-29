import type { FieldInfo } from "../lib/engine";

interface SchemaTableProps {
  fields: FieldInfo[];
  selectedColumns?: Set<string>;
  onToggleColumn?: (name: string) => void;
}

export function SchemaTable({
  fields,
  selectedColumns,
  onToggleColumn,
}: SchemaTableProps) {
  if (fields.length === 0) return null;

  const selectable = Boolean(onToggleColumn && selectedColumns);

  return (
    <div className="overflow-auto rounded-lg border border-[var(--border)]">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-[var(--bg-elevated)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
          <tr>
            <th className="px-3 py-2">Column</th>
            <th className="px-3 py-2">Type</th>
            {selectable && <th className="px-3 py-2">Include</th>}
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => (
            <tr key={field.name} className="border-t border-[var(--border)]">
              <td className="px-3 py-2 font-mono text-[var(--text-primary)]">
                {field.name}
              </td>
              <td className="px-3 py-2 text-[var(--text-secondary)]">{field.dtype}</td>
              {selectable && selectedColumns && onToggleColumn && (
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selectedColumns.has(field.name)}
                    onChange={() => onToggleColumn(field.name)}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
