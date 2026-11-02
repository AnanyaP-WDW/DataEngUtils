import type { FieldInfo, Op } from "../lib/engine";
import {
  isComparable,
  isIntegerDtype,
  opsFor,
  type FilterCondition,
  type FilterMode,
} from "../lib/filter";

const OP_LABELS: Record<Op, string> = {
  eq: "=",
  ne: "≠",
  gt: ">",
  ge: "≥",
  lt: "<",
  le: "≤",
};

interface FilterBuilderProps {
  fields: FieldInfo[];
  conditions: FilterCondition[];
  mode: FilterMode;
  onConditionsChange: (conditions: FilterCondition[]) => void;
  onModeChange: (mode: FilterMode) => void;
  disabled?: boolean;
}

export function FilterBuilder({
  fields,
  conditions,
  mode,
  onConditionsChange,
  onModeChange,
  disabled = false,
}: FilterBuilderProps) {
  const columns = fields.filter((field) => isComparable(field.dtype));
  if (columns.length === 0) return null;

  const dtypeOf = (name: string) =>
    fields.find((field) => field.name === name)?.dtype ?? "str";

  const update = (index: number, patch: Partial<FilterCondition>) => {
    onConditionsChange(
      conditions.map((condition, position) =>
        position === index ? { ...condition, ...patch } : condition,
      ),
    );
  };

  const selectClass =
    "rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1 text-sm";

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <div className="flex flex-wrap items-center gap-2">
        <legend className="text-sm font-semibold text-[var(--text-primary)]">
          Filter
        </legend>
        {conditions.length > 1 && (
          <label className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
            Match
            <select
              aria-label="Filter combinator"
              value={mode}
              onChange={(event) => onModeChange(event.target.value as FilterMode)}
              className={selectClass}
            >
              <option value="and">all (AND)</option>
              <option value="or">any (OR)</option>
            </select>
          </label>
        )}
      </div>

      {conditions.map((condition, index) => {
        const dtype = dtypeOf(condition.column);
        const ops = opsFor(dtype);
        return (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Column ${index + 1}`}
              value={condition.column}
              onChange={(event) => {
                const column = event.target.value;
                const nextDtype = dtypeOf(column);
                update(index, {
                  column,
                  op: opsFor(nextDtype)[0],
                });
              }}
              className={selectClass}
            >
              {columns.map((field) => (
                <option key={field.name} value={field.name}>
                  {field.name}
                </option>
              ))}
            </select>

            <select
              aria-label={`Operator ${index + 1}`}
              value={condition.op}
              onChange={(event) => update(index, { op: event.target.value as Op })}
              className={selectClass}
            >
              {ops.map((op) => (
                <option key={op} value={op}>
                  {OP_LABELS[op]}
                </option>
              ))}
            </select>

            {dtype === "bool" ? (
              <select
                aria-label={`Value ${index + 1}`}
                value={condition.value || "true"}
                onChange={(event) => update(index, { value: event.target.value })}
                className={selectClass}
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            ) : (
              <input
                aria-label={`Value ${index + 1}`}
                type="text"
                value={condition.value}
                onChange={(event) => update(index, { value: event.target.value })}
                placeholder="value"
                inputMode={
                  dtype.startsWith("f")
                    ? "decimal"
                    : isIntegerDtype(dtype)
                      ? "numeric"
                      : "text"
                }
                className={`${selectClass} w-32`}
              />
            )}

            <button
              type="button"
              aria-label={`Remove condition ${index + 1}`}
              onClick={() =>
                onConditionsChange(conditions.filter((_, position) => position !== index))
              }
              className="rounded-md px-2 py-1 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() =>
          onConditionsChange([
            ...conditions,
            { column: columns[0].name, op: "eq", value: "" },
          ])
        }
        className="rounded-md border border-[var(--border)] px-3 py-1 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
      >
        + Add condition
      </button>
    </fieldset>
  );
}
