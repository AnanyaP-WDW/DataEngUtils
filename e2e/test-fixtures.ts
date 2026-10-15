import { test as base, expect } from "@playwright/test";

interface OfflineGuard {
  externalRequests: string[];
}

const LICENSE_STATE_KEY = "dataengutils:license.json:state";

const LICENSED_STATE = {
  copyCount: 0,
  licensed: true,
  licenseKey: "e2e-seeded",
  licenseEmail: "qa@dataengutils.com",
  licenseType: "personal",
  nudgeDismissedPermanently: false,
  lastRevocationCheck: null,
};

/**
 * Auto fixture: fails the test if the app sends any request off-origin, so a
 * regression that phones home (analytics, fonts, a stray fetch) is caught.
 */
export const test = base.extend<OfflineGuard>({
  externalRequests: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL ?? "http://localhost:4173").origin;
      const requests: string[] = [];

      page.on("request", (request) => {
        const url = new URL(request.url());
        if (url.protocol !== "http:" && url.protocol !== "https:") return;
        if (url.origin !== origin) requests.push(request.url());
      });

      await use(requests);
      expect(requests, "app must not make external network requests").toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Licensed context: seeds the store before the app boots so Pro tools are
 * interactive. Bypasses crypto on purpose — activation is covered separately.
 */
export const licensedTest = test.extend<{ seedLicense: void }>({
  seedLicense: [
    async ({ page }, use) => {
      await page.addInitScript(
        ([key, value]) => localStorage.setItem(key, value),
        [LICENSE_STATE_KEY, JSON.stringify(LICENSED_STATE)],
      );
      await use();
    },
    { auto: true },
  ],
});

export { expect };
