import { describe, expect, it } from "vitest";
import { convertTimestamp, zonedHour } from "./format";

describe("convertTimestamp", () => {
  it("handles NYC DST spring forward in March", () => {
    const result = convertTimestamp("1710000000", "America/New_York");
    expect(result.error).toBeUndefined();
    expect(result.result?.lines.some((line) => line.includes("America/New_York"))).toBe(true);
    expect(zonedHour("2024-03-10T07:00:00.000Z", "America/New_York")).toBe(3);
  });

  it("handles NYC DST fall back in November", () => {
    expect(zonedHour("2024-11-03T05:30:00.000Z", "America/New_York")).toBe(1);
    const result = convertTimestamp("1730610000", "America/New_York");
    expect(result.error).toBeUndefined();
  });

  it("returns an error for invalid input", () => {
    const result = convertTimestamp("not-a-date", "UTC");
    expect(result.error).toBeDefined();
  });
});
