import { decodeJwt, decodeProtectedHeader } from "jose";
import type { ToolErrorInfo } from "../../lib/tool-types";

export interface JwtDebugResult {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  summary: string[];
}

function formatTimestamp(value: unknown): string | null {
  if (typeof value !== "number") return null;
  return new Date(value * 1000).toISOString();
}

export function debugJwt(input: string): { result?: JwtDebugResult; error?: ToolErrorInfo } {
  const token = input.trim();
  if (!token) {
    return { result: undefined };
  }

  try {
    const header = decodeProtectedHeader(token) as Record<string, unknown>;
    const payload = decodeJwt(token) as Record<string, unknown>;

    const summary: string[] = [
      `Algorithm: ${String(header.alg ?? "unknown")}`,
      `Type: ${String(header.typ ?? "unknown")}`,
    ];

    if (payload.exp !== undefined) {
      const expires = formatTimestamp(payload.exp);
      summary.push(`Expires: ${expires ?? String(payload.exp)}`);
      if (typeof payload.exp === "number") {
        summary.push(payload.exp * 1000 > Date.now() ? "Status: not expired" : "Status: expired");
      }
    }

    if (payload.iat !== undefined) {
      summary.push(`Issued at: ${formatTimestamp(payload.iat) ?? String(payload.iat)}`);
    }

    if (payload.nbf !== undefined) {
      summary.push(`Not before: ${formatTimestamp(payload.nbf) ?? String(payload.nbf)}`);
    }

    return {
      result: {
        header,
        payload,
        summary,
      },
    };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Invalid JWT token.",
      },
    };
  }
}

export function formatJwtOutput(result: JwtDebugResult): string {
  return [
    "Summary",
    ...result.summary.map((line) => `- ${line}`),
    "",
    "Header",
    JSON.stringify(result.header, null, 2),
    "",
    "Payload",
    JSON.stringify(result.payload, null, 2),
  ].join("\n");
}
