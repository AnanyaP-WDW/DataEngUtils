import { test as base, expect, type BrowserContext } from "@playwright/test";
import { LICENSE_PUBLIC_JWK, REVOCATION_ENDPOINT } from "../src/lib/license/constants";
import { createTestLicenseKey, TEST_PUBLIC_JWK } from "../src/test/license-keys";

interface Guards {
  externalRequests: string[];
  consoleErrors: string[];
}

const LICENSE_STATE_KEY = "dataengutils:license.json:state";

/** Console errors that are expected and not app bugs. */
const IGNORED_CONSOLE_ERRORS = [
  // Expected while a test deliberately takes the browser offline.
  /ERR_INTERNET_DISCONNECTED/,
  /Failed to fetch/,
];

/**
 * Licensing tests need a key the app trusts. The production build hard-codes
 * the production public key (by contract), so the only way to exercise the real
 * verification path is to serve the same bundle with the test public key
 * substituted in the test browser. Nothing test-only ships in `dist/`.
 */
async function installTestTrustAnchor(context: BrowserContext): Promise<void> {
  await context.route("**/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes(LICENSE_PUBLIC_JWK.x)) {
      await route.fulfill({ response, body });
      return;
    }
    await route.fulfill({
      response,
      body: body.split(LICENSE_PUBLIC_JWK.x).join(TEST_PUBLIC_JWK.x),
    });
  });
}

/**
 * Stub the landing-site revocation endpoint (and its CORS preflight). Tests
 * assert that this is the only cross-origin request the app makes.
 */
async function stubRevocation(
  context: BrowserContext,
  origin: string,
  revoked: boolean,
): Promise<void> {
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
  };
  await context.route(REVOCATION_ENDPOINT, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ revoked }),
    });
  });
}

/**
 * Auto fixtures shared by every test:
 * - `externalRequests` fails the test on any off-origin request (privacy),
 *   except the licence revocation check and the self-hosted analytics script.
 * - `consoleErrors` fails the test on any console error or uncaught exception.
 */
export const test = base.extend<Guards>({
  externalRequests: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL ?? "http://localhost:4173").origin;
      const requests: string[] = [];

      page.on("request", (request) => {
        const url = new URL(request.url());
        if (url.protocol !== "http:" && url.protocol !== "https:") return;
        if (url.origin === origin) return;
        // Allowed: the revocation check and the self-hosted analytics script.
        if (request.url() === REVOCATION_ENDPOINT) return;
        if (url.origin === "https://plausible.ananyapathak.xyz") return;
        requests.push(request.url());
      });

      await use(requests);
      expect(requests, "app must only call the licence and analytics endpoints").toEqual(
        [],
      );
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      const record = (text: string) => {
        if (!IGNORED_CONSOLE_ERRORS.some((pattern) => pattern.test(text))) {
          errors.push(text);
        }
      };
      page.on("console", (message) => {
        if (message.type() === "error") record(message.text());
      });
      page.on("pageerror", (error) => record(String(error)));

      await use(errors);
      expect(errors, "no console errors during the test").toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Licensed context: patch the served bundle to trust the committed test key,
 * seed a real test-signed licence, and stub revocation as "not revoked".
 * `licensed` stays false on purpose — the app must derive it from the signature.
 */
export const licensedTest = test.extend<{ seedLicense: void }>({
  seedLicense: [
    async ({ page, context, baseURL }, use) => {
      const origin = new URL(baseURL ?? "http://localhost:4173").origin;
      await installTestTrustAnchor(context);
      await stubRevocation(context, origin, false);

      const licenseKey = await createTestLicenseKey({
        email: "qa@dataengutils.com",
      });
      await page.addInitScript(
        ([key, value]) => localStorage.setItem(key, value),
        [
          LICENSE_STATE_KEY,
          JSON.stringify({
            copyCount: 0,
            licensed: false,
            licenseKey,
            licenseEmail: null,
            licenseType: null,
            nudgeDismissedPermanently: false,
            lastRevocationCheck: null,
            revokedHashes: [],
          }),
        ],
      );
      await use();
    },
    { auto: true },
  ],
});

export { stubRevocation, LICENSE_STATE_KEY, REVOCATION_ENDPOINT };

export { expect };
