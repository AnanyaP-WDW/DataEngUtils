import { useMemo } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { explainSql } from "./format";

const SAMPLE = `SELECT
  o.id,
  o.amount,
  c.name AS customer_name
FROM orders o
JOIN customers c ON o.customer_id = c.id
WHERE o.status = 'completed'
ORDER BY o.created_at DESC`;

export function SqlQueryExplainerTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "sql-query-explainer",
    initialValue: SAMPLE,
    initialInput: props.initialInput,
  });

  const result = useMemo(() => explainSql(input), [input]);

  return (
    <ToolShell
      {...props}
      toolId="sql-query-explainer"
      history={history}
      title="SQL Query Explainer"
      description="Parse SQL into an AST-based breakdown — tables, columns, JOINs, CTEs, and subqueries."
      input={input}
      output={result.output ?? ""}
      error={result.error ?? null}
      onInputChange={setInput}
      onClear={clear}
      inputLanguage="sql"
      outputLanguage="plain"
    />
  );
}
