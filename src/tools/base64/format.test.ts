import { describe, expect, it } from "vitest";
import { convertBase64 } from "./format";

describe("convertBase64", () => {
  it("encodes and decodes text", () => {
    const encoded = convertBase64("DataEngUtils", "encode");
    const decoded = convertBase64(encoded.output ?? "", "decode");
    expect(decoded.output).toBe("DataEngUtils");
  });

  it("returns an error for invalid base64", () => {
    const result = convertBase64("%%%", "decode");
    expect(result.error).toBeDefined();
  });
});
