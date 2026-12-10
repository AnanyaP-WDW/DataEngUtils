import { Parser } from "node-sql-parser/build/postgresql";
import type { ToolErrorInfo } from "../../lib/tool-types";

const parser = new Parser();

interface TableRef {
  name: string;
  alias?: string;
}

interface ColumnRef {
  name: string;
  table?: string;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function getColName(col: unknown): string | undefined {
  if (typeof col === "string") return col === "*" ? "*" : col;
  if (isObject(col)) {
    const expr = col.expr;
    if (isObject(expr) && typeof expr.value === "string") return expr.value;
  }
  return undefined;
}

function walkNode(node: unknown, ctx: {
  tables: TableRef[];
  columns: ColumnRef[];
  joins: string[];
  ctes: string[];
  subqueries: number;
}): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) walkNode(item, ctx);
    return;
  }
  if (!isObject(node)) return;

  if (node.type === "select") {
    if (Array.isArray(node.from)) {
      for (const f of node.from) {
        if (isObject(f) && typeof f.table === "string") {
          ctx.tables.push({ name: f.table, alias: typeof f.as === "string" ? f.as : undefined });
          if (typeof f.join === "string") ctx.joins.push(f.join);
          if (f.on) walkNode(f.on, ctx);
        }
      }
    }

    if (Array.isArray(node.columns)) {
      for (const col of node.columns) {
        if (isObject(col) && isObject(col.expr) && col.expr.type === "column_ref") {
          const name = getColName(col.expr.column);
          if (name) {
            ctx.columns.push({ name, table: typeof col.expr.table === "string" ? col.expr.table : undefined });
          }
        }
      }
    }

    if (node.where) walkNode(node.where, ctx);
    if (node.groupby) walkNode(node.groupby, ctx);
    if (node.having) walkNode(node.having, ctx);
    if (node.orderby) walkNode(node.orderby, ctx);
  }

  if (node.with && Array.isArray(node.with)) {
    for (const cte of node.with) {
      if (isObject(cte)) {
        const nameObj = cte.name;
        if (isObject(nameObj) && typeof nameObj.value === "string") {
          ctx.ctes.push(nameObj.value);
        }
        if (cte.stmt) walkNode(cte.stmt, ctx);
      }
    }
  }

  if (node.type === "column_ref") {
    const name = getColName(node.column);
    if (name) {
      ctx.columns.push({ name, table: typeof node.table === "string" ? node.table : undefined });
    }
  }

  if (node.type === "subquery" || (isObject(node.expr) && node.expr.type === "select")) {
    ctx.subqueries++;
    if (node.expr) walkNode(node.expr, ctx);
  }

  if (node.left) walkNode(node.left, ctx);
  if (node.right) walkNode(node.right, ctx);
  if (node.arguments && Array.isArray(node.arguments)) walkNode(node.arguments, ctx);
  if (node._next) walkNode(node._next, ctx);
}

export function explainSql(input: string): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  let ast: unknown;
  try {
    ast = parser.astify(trimmed, { database: "PostgreSQL" });
  } catch (e) {
    return { error: { message: `Could not parse SQL: ${e instanceof Error ? e.message : "parse error"}` } };
  }

  const ctx = { tables: [] as TableRef[], columns: [] as ColumnRef[], joins: [] as string[], ctes: [] as string[], subqueries: 0 };
  walkNode(ast, ctx);

  const lines: string[] = ["SQL Query Analysis", "══════════════════"];

  if (ctx.ctes.length > 0) {
    lines.push("");
    lines.push(`CTEs (${ctx.ctes.length}):`);
    for (const cte of ctx.ctes) lines.push(`  └─ ${cte}`);
  }

  if (ctx.tables.length > 0) {
    lines.push("");
    lines.push(`Tables (${ctx.tables.length}):`);
    for (const t of ctx.tables) {
      lines.push(`  └─ ${t.name}${t.alias ? ` AS ${t.alias}` : ""}`);
    }
  }

  const uniqueCols = [...new Map(ctx.columns.map((c) => [`${c.table ?? ""}.${c.name}`, c])).values()];
  if (uniqueCols.length > 0) {
    lines.push("");
    lines.push(`Columns (${uniqueCols.length}):`);
    for (const c of uniqueCols) {
      lines.push(`  └─ ${c.table ? `${c.table}.` : ""}${c.name}`);
    }
  }

  if (ctx.joins.length > 0) {
    lines.push("");
    lines.push(`Joins (${ctx.joins.length}):`);
    for (const j of ctx.joins) lines.push(`  └─ ${j}`);
  }

  if (ctx.subqueries > 0) {
    lines.push("");
    lines.push(`Subqueries: ${ctx.subqueries}`);
  }

  lines.push("");
  lines.push("Summary:");
  lines.push(`  Tables: ${ctx.tables.length} | Columns: ${uniqueCols.length} | CTEs: ${ctx.ctes.length} | Joins: ${ctx.joins.length} | Subqueries: ${ctx.subqueries}`);

  return { output: lines.join("\n") };
}
