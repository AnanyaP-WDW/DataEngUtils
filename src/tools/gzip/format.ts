import { gzipCompress, gzipDecompress } from "../../lib/tauri";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { GzipMode } from "./config";

export async function processGzip(
  input: string,
  mode: GzipMode,
): Promise<{ output?: string; error?: ToolErrorInfo }> {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  try {
    if (mode === "compress") {
      const result = await gzipCompress(input);
      return { output: result };
    } else {
      const result = await gzipDecompress(trimmed);
      return { output: result };
    }
  } catch (e) {
    return {
      error: {
        message: e instanceof Error ? e.message : "Gzip operation failed.",
      },
    };
  }
}
