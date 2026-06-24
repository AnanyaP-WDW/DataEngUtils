import { describe, expect, it } from "vitest";
import { SAMPLE_JWT } from "./config";
import { debugJwt } from "./decode";

describe("debugJwt", () => {
  it("decodes a sample JWT payload and header", () => {
    const result = debugJwt(SAMPLE_JWT);
    expect(result.error).toBeUndefined();
    expect(result.result?.header.alg).toBe("HS256");
    expect(result.result?.payload.sub).toBe("1234567890");
  });

  it("returns an error for malformed tokens", () => {
    const result = debugJwt("bad.token.value");
    expect(result.error).toBeDefined();
  });
});
