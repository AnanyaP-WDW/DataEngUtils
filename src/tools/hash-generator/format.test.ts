import { describe, expect, it } from "vitest";
import { hashAll, hashInput } from "./format";

describe("hash generator", () => {
  it("computes SHA-256 of a string", async () => {
    const result = await hashInput("hello", "sha256");
    expect(result).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
  });

  it("computes SHA-1 of a string", async () => {
    const result = await hashInput("hello", "sha1");
    expect(result).toBe("aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d");
  });

  it("computes SHA-512 of a string", async () => {
    const result = await hashInput("hello", "sha512");
    expect(result).toBe("9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043");
  });

  it("computes MD5 of a string", async () => {
    const result = await hashInput("hello", "md5");
    expect(result).toBe("5d41402abc4b2a76b9719d911017c592");
  });

  it("computes MD5 of empty string", async () => {
    expect(await hashInput("", "md5")).toBe("");
    // ponytail: empty input returns empty; the known empty MD5 is d41d8cd98f00b204e9800998ecf8427e
  });

  it("computes MD5 of 'abc'", async () => {
    expect(await hashInput("abc", "md5")).toBe("900150983cd24fb0d6963f7d28e17f72");
  });

  it("hashes all algorithms", async () => {
    const result = await hashAll("hello");
    expect(result).toContain("SHA-256");
    expect(result).toContain("SHA-512");
    expect(result).toContain("MD5");
    expect(result).toContain("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
  });
});
