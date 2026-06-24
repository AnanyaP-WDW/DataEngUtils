import { describe, expect, it } from "vitest";
import { formatJson } from "../tools/json-formatter/format";
import { generateDdl } from "../tools/json-to-ddl/format";
import { DEFAULT_DDL_OPTIONS, SAMPLE_JSON } from "../tools/json-to-ddl/config";
import { inspectJsonl } from "../tools/jsonl-inspector/format";
import { SAMPLE_JSONL } from "../tools/jsonl-inspector/config";
import { formatSql } from "../tools/sql-formatter/format";
import { DEFAULT_SQL_OPTIONS } from "../tools/sql-formatter/config";

function kb(size: number): string {
  return "x".repeat(size);
}

describe("M5 performance guardrails", () => {
  it("keeps core text tools under 100ms for 100KB payloads", () => {
    const payload = kb(100_000);
    const jsonPayload = JSON.stringify({ data: payload, items: [{ id: 1, name: payload.slice(0, 1000) }] });
    const jsonlPayload = `${SAMPLE_JSONL}\n${JSON.stringify({ data: payload })}`;

    const cases = [
      ["sql-formatter", () => formatSql(`select '${payload.slice(0, 1000)}' from t`, DEFAULT_SQL_OPTIONS)],
      ["json-formatter", () => formatJson(jsonPayload, 2)],
      ["json-to-ddl", () => generateDdl(SAMPLE_JSON, DEFAULT_DDL_OPTIONS)],
      ["jsonl-inspector", () => inspectJsonl(jsonlPayload)],
    ] as const;

    for (const [name, fn] of cases) {
      const start = performance.now();
      fn();
      const elapsed = performance.now() - start;
      expect(elapsed, `${name} exceeded 100ms`).toBeLessThan(100);
    }
  });
});
