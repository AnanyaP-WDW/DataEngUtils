import type { ToolErrorInfo } from "../../lib/tool-types";

function parseJsonError(message: string): ToolErrorInfo {
  const match = message.match(/position\s+(\d+)/i);
  if (!match) {
    return { message: `Invalid JSON: ${message}` };
  }

  return {
    message: "Invalid JSON input.",
    column: Number(match[1]) + 1,
  };
}

export function formatJson(
  input: string,
  indent = 2,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) {
    return { output: "" };
  }

  try {
    const parsed: unknown = JSON.parse(input);
    return { output: JSON.stringify(parsed, null, indent) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid JSON input.";
    return { error: parseJsonError(message) };
  }
}

export function minifyJson(input: string): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) {
    return { output: "" };
  }

  try {
    const parsed: unknown = JSON.parse(input);
    return { output: JSON.stringify(parsed) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid JSON input.";
    return { error: parseJsonError(message) };
  }
}
