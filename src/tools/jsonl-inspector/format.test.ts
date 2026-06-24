import { describe, expect, it } from "vitest";
import { SAMPLE_JSONL } from "./config";
import { inspectJsonl } from "./format";

describe("inspectJsonl", () => {
  it("counts valid and invalid JSONL records", () => {
    const result = inspectJsonl(SAMPLE_JSONL);
    expect(result.result?.validLines).toBe(2);
    expect(result.result?.invalidLines).toBe(1);
  });

  it("handles empty input", () => {
    const result = inspectJsonl("");
    expect(result.result?.totalLines).toBe(0);
  });
});
