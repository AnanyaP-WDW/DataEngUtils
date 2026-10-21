import { licensedTest as test, expect } from "./test-fixtures";

test("sidebar is fixed on desktop widths", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Tools" })).toBeVisible();
  // The toggle is only offered below the lg breakpoint.
  await expect(page.getByRole("button", { name: "Toggle sidebar" })).toBeHidden();
});

test("sidebar collapses and toggles below 1024px", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/");

  const sidebar = page.getByRole("complementary", { name: "Tools" });
  await expect(sidebar).toBeHidden();

  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await expect(sidebar).toBeVisible();

  // Selecting a tool closes the drawer.
  await page.getByRole("button", { name: "SQL Formatter" }).click();
  await expect(sidebar).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 2, name: "SQL Formatter" }),
  ).toBeVisible();
});

test("Cmd/Ctrl+K focuses the tool search", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search tools" });
  // Licence verification runs before the shell mounts, so wait for the UI.
  await expect(search).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(search).toBeFocused();
});
