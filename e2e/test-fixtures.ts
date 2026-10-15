import { test as base, expect } from "@playwright/test";

interface OfflineGuard {
  externalRequests: string[];
}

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

export { expect };
