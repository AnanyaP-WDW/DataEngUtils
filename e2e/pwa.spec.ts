import path from "node:path";
import { test, expect } from "./test-fixtures";
import { openTool } from "./helpers";

test.use({ serviceWorkers: "allow" });

test("exposes an installable web app manifest and a service worker", async ({
  page,
}) => {
  await page.goto("/");

  const href = await page.getAttribute('link[rel="manifest"]', "href");
  expect(href).toBeTruthy();

  const response = await page.request.get(new URL(href!, page.url()).toString());
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();

  expect(manifest.name).toContain("DataEngUtils");
  expect(manifest.display).toBe("standalone");
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");

  const registrations = await page.evaluate(async () => {
    const list = await navigator.serviceWorker.getRegistrations();
    return list.length;
  });
  expect(registrations).toBeGreaterThan(0);
});

test("works fully offline after the first load, including the wasm engine", async ({
  page,
  context,
}) => {
  await page.goto("/");

  // Wait for the service worker to install, then reload so it controls the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    undefined,
    { timeout: 30_000 },
  );

  await context.setOffline(true);

  // The shell must render with no network at all.
  await openTool(page, "Parquet Inspector");
  await expect(
    page.getByRole("heading", { level: 2, name: "Parquet Inspector" }),
  ).toBeVisible();

  // ...and the Parquet engine (wasm) must still parse a real file offline.
  await page
    .locator('[data-testid="file-tool-input"]')
    .setInputFiles(path.resolve("e2e/fixtures/parquet/people_snappy.parquet"));
  await expect(page.getByRole("cell", { name: "id", exact: true }).first()).toBeVisible();
  await expect(page.getByText("Polars")).toBeVisible();

  // ...and bundled sample files are precached so 1-click samples work offline too.
  await page.getByRole("button", { name: "Avro File Inspector" }).click();
  await page.getByRole("button", { name: "Load sample file" }).click();
  await expect(page.getByRole("cell", { name: "amount_cents", exact: true })).toBeVisible();

  await context.setOffline(false);
});
