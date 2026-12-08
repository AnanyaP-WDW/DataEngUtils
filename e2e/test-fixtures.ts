import { test as base, expect } from "@playwright/test";

interface Guards {
  externalRequests: string[];
  consoleErrors: string[];
}

/** Console errors that are expected and not app bugs. */
const IGNORED_CONSOLE_ERRORS = [
  // Expected while a test deliberately takes the browser offline.
  /ERR_INTERNET_DISCONNECTED/,
  /Failed to fetch/,
];

/**
 * Auto fixtures shared by every test:
 * - `externalRequests` fails the test on any off-origin request (zero-network privacy guarantee).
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
        requests.push(request.url());
      });

      await use(requests);
      expect(requests, "app must make zero off-origin requests").toEqual([]);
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

export { expect };
