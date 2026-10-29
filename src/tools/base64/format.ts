import type { ToolErrorInfo } from "../../lib/tool-types";
import type { Base64Mode } from "./config";

export function convertBase64(
  input: string,
  mode: Base64Mode,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) return { output: "" };

  try {
    if (mode === "encode") {
      return { output: btoa(unescape(encodeURIComponent(input))) };
    }

    const decoded = decodeURIComponent(escape(atob(input.trim())));
    return { output: decoded };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Invalid Base64 input.",
      },
    };
  }
}

export async function convertBase64File(
  file: File,
  mode: Base64Mode,
): Promise<{ output?: string; error?: ToolErrorInfo }> {
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (mode === "encode") {
    // Chunked to avoid call-stack limits and O(n^2) string concatenation.
    const CHUNK = 0x8000;
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
    }
    return { output: btoa(binary) };
  }

  try {
    const text = new TextDecoder().decode(bytes);
    return { output: text };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Unable to decode file as Base64.",
      },
    };
  }
}
