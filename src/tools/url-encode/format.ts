import type { ToolErrorInfo } from "../../lib/tool-types";
import type { UrlMode } from "./config";

export type UrlOperation = "encode" | "decode";

export function convertUrl(
  input: string,
  operation: UrlOperation,
  mode: UrlMode,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) return { output: "" };

  try {
    if (operation === "encode") {
      return {
        output: mode === "full" ? encodeURI(input) : encodeURIComponent(input),
      };
    }

    return {
      output: mode === "full" ? decodeURI(input) : decodeURIComponent(input),
    };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Invalid URL encoding input.",
      },
    };
  }
}
