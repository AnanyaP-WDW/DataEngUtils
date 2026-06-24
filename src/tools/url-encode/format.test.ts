import { describe, expect, it } from "vitest";
import { convertUrl } from "./format";

describe("convertUrl", () => {
  it("encodes URL components", () => {
    const result = convertUrl("data eng", "encode", "component");
    expect(result.output).toBe("data%20eng");
  });

  it("decodes URL components", () => {
    const result = convertUrl("data%20eng", "decode", "component");
    expect(result.output).toBe("data eng");
  });
});
