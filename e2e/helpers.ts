import { expect, type Page } from "@playwright/test";

/** Go home and open a tool from the sidebar by its visible name. */
export async function openTool(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name }).click();
}

/**
 * Replace a CodeMirror editor's contents. The input editor is index 0; the
 * read-only output editor is index 1 (text-diff adds a second input at 1).
 */
export async function setEditor(
  page: Page,
  text: string,
  index = 0,
): Promise<void> {
  const editor = page.locator(".cm-content").nth(index);
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(text);
}

export async function setInput(page: Page, text: string): Promise<void> {
  await setEditor(page, text, 0);
}
