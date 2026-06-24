import { describe, expect, it } from "vitest";
import { parseCronExpression } from "./format";

describe("parseCronExpression", () => {
  it("parses a weekday cron expression", () => {
    const result = parseCronExpression("0 9 * * 1-5", "unix");
    expect(result.error).toBeUndefined();
    expect(result.result?.description.toLowerCase()).toContain("9");
    expect(result.result?.nextRunsLocal).toHaveLength(10);
    expect(result.result?.heatmap.some((row) => row.some(Boolean))).toBe(true);
  });

  it("returns an error for invalid cron input", () => {
    const result = parseCronExpression("not a cron", "unix");
    expect(result.error).toBeDefined();
  });
});
