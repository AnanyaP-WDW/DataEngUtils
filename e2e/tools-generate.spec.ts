import { licensedTest as test, expect } from "./test-fixtures";
import { openTool, setInput } from "./helpers";

test("UUID Generator generates v4 UUIDs and decodes one", async ({ page }) => {
  await openTool(page, "UUID Generator");
  const output = page.locator(".cm-content").nth(1);
  await expect(output).toContainText(
    /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/,
  );

  await page.getByLabel("Mode").selectOption({ label: "Decode" });
  await setInput(page, "550e8400-e29b-41d4-a716-446655440000");
  await expect(output).toContainText("Version: v4");
});

test("Test Data Generator emits rows for the given fields", async ({ page }) => {
  await openTool(page, "Test Data Generator");
  await setInput(page, '[{"name":"id","type":"integer"}]');
  await expect(page.locator(".cm-content").nth(1)).toContainText("id");
});

test("Mock SQL Data generates INSERTs from DDL", async ({ page }) => {
  await openTool(page, "Mock SQL Data");
  await expect(page.locator(".cm-content").nth(1)).toContainText(
    "INSERT INTO orders",
  );
});

test("Hash Generator produces a known SHA-256 digest", async ({ page }) => {
  await openTool(page, "Hash Generator");
  await setInput(page, "abc");
  await expect(page.locator(".cm-content").nth(1)).toContainText(
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});
