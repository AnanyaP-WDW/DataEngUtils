import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestLicenseKey, TEST_PUBLIC_JWK } from "../test/license-keys";

const memory: Record<string, unknown> = {};

vi.mock("./storage", () => ({
  LazyStore: vi.fn(function MockLazyStore() {
    return {
      get: vi.fn(async (key: string) => memory[key]),
      set: vi.fn(async (key: string, value: unknown) => {
        memory[key] = value;
      }),
      save: vi.fn(async () => undefined),
    };
  }),
}));

vi.mock("./license/constants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./license/constants")>();
  const { TEST_PUBLIC_JWK: testKey } = await import("../test/license-keys");
  return { ...actual, LICENSE_PUBLIC_JWK: testKey };
});

const { activateLicense, getLicenseState, maybeCheckRevocation } = await import(
  "./license"
);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

const fetchMock = vi.fn();

describe("license state", () => {
  beforeEach(() => {
    for (const key of Object.keys(memory)) delete memory[key];
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", { onLine: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("derives licensed from the signed key, not the stored flag", async () => {
    const key = await createTestLicenseKey({ email: "qa@dataengutils.com" });
    await activateLicense(key, TEST_PUBLIC_JWK);

    expect((await getLicenseState()).licensed).toBe(true);

    memory.state = { licensed: true, licenseKey: null, copyCount: 7 };
    const state = await getLicenseState();
    expect(state.licensed).toBe(false);
    expect(state.copyCount).toBe(7);
  });

  it("treats a rotated/tampered stored key as demo", async () => {
    const key = await createTestLicenseKey();
    memory.state = { licensed: true, licenseKey: `${key}x`, copyCount: 2 };

    const state = await getLicenseState();
    expect(state.licensed).toBe(false);
    expect(state.copyCount).toBe(2);
  });

  it("honours a locally blacklisted revoked key", async () => {
    const key = await createTestLicenseKey();
    memory.state = {
      licensed: true,
      licenseKey: key,
      revokedHashes: [await sha256Hex(key)],
      copyCount: 0,
    };

    expect((await getLicenseState()).licensed).toBe(false);
  });

  it("sends only a hash to the revocation endpoint", async () => {
    const key = await createTestLicenseKey();
    await activateLicense(key, TEST_PUBLIC_JWK);
    fetchMock.mockResolvedValue(jsonResponse({ revoked: false }));

    await maybeCheckRevocation();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toEqual({ hash: await sha256Hex(key) });
    expect(JSON.stringify(body)).not.toContain(key);
    expect((await getLicenseState()).licensed).toBe(true);
  });

  it("locks a revoked licence and refuses to re-activate the same key", async () => {
    const key = await createTestLicenseKey();
    await activateLicense(key, TEST_PUBLIC_JWK);
    fetchMock.mockResolvedValue(jsonResponse({ revoked: true }));

    await maybeCheckRevocation();

    let state = await getLicenseState();
    expect(state.licensed).toBe(false);
    expect(state.licenseKey).toBeNull();
    expect(state.revokedHashes).toEqual([await sha256Hex(key)]);

    await expect(activateLicense(key, TEST_PUBLIC_JWK)).rejects.toThrow(
      /revoked/i,
    );
    state = await getLicenseState();
    expect(state.licensed).toBe(false);
  });

  it("treats a 403 as revoked", async () => {
    const key = await createTestLicenseKey();
    await activateLicense(key, TEST_PUBLIC_JWK);
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    await maybeCheckRevocation();

    expect((await getLicenseState()).licensed).toBe(false);
  });

  it("fails open when the endpoint is offline", async () => {
    const key = await createTestLicenseKey();
    await activateLicense(key, TEST_PUBLIC_JWK);
    fetchMock.mockRejectedValue(new Error("offline"));

    await maybeCheckRevocation();

    const state = await getLicenseState();
    expect(state.licensed).toBe(true);
    expect(state.lastRevocationCheck).toBeNull();
  });

  it("fails open on server errors without caching the check", async () => {
    const key = await createTestLicenseKey();
    await activateLicense(key, TEST_PUBLIC_JWK);
    fetchMock.mockResolvedValue(new Response("oops", { status: 500 }));

    await maybeCheckRevocation();

    const state = await getLicenseState();
    expect(state.licensed).toBe(true);
    expect(state.lastRevocationCheck).toBeNull();
  });

  it("ignores a revocation response for a licence replaced mid-flight", async () => {
    const oldKey = await createTestLicenseKey({ email: "old@dataengutils.com" });
    const newKey = await createTestLicenseKey({ email: "new@dataengutils.com" });
    await activateLicense(oldKey, TEST_PUBLIC_JWK);

    let resolveFetch: ((response: Response) => void) | undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const pending = maybeCheckRevocation();
    await vi.waitFor(() => expect(resolveFetch).toBeDefined());
    await activateLicense(newKey, TEST_PUBLIC_JWK);
    resolveFetch!(jsonResponse({ revoked: true }));
    await pending;

    const state = await getLicenseState();
    expect(state.licensed).toBe(true);
    expect(state.licenseEmail).toBe("new@dataengutils.com");
  });

  it("checks at most once per day", async () => {
    const key = await createTestLicenseKey();
    await activateLicense(key, TEST_PUBLIC_JWK);
    memory.state = {
      ...(memory.state as Record<string, unknown>),
      lastRevocationCheck: Date.now(),
    };

    await maybeCheckRevocation();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
