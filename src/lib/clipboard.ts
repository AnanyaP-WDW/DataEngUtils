export interface ClipboardRule {
  test: (value: string) => boolean;
  toolId: string;
  label: string;
}

export interface ClipboardDetection {
  toolId: string;
  label: string;
  content: string;
}

export const CLIPBOARD_RULES: ClipboardRule[] = [
  {
    test: (s) => /^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|WITH)\s/i.test(s),
    toolId: "sql-formatter",
    label: "SQL query",
  },
  {
    test: (s) => {
      try {
        const parsed = JSON.parse(s);
        return typeof parsed === "object" && parsed !== null;
      } catch {
        return false;
      }
    },
    toolId: "json-formatter",
    label: "JSON",
  },
  {
    test: (s) => s.startsWith("eyJ"),
    toolId: "jwt-debugger",
    label: "JWT token",
  },
  {
    test: (s) => /^[A-Za-z0-9+/]{20,}={0,2}$/.test(s.trim()),
    toolId: "base64",
    label: "Base64 string",
  },
  {
    test: (s) => /^\d{10}$|^\d{13}$|^\d{16}$/.test(s.trim()),
    toolId: "timestamp-converter",
    label: "Unix timestamp",
  },
  {
    test: (s) =>
      /postgres:\/\/|mysql:\/\/|snowflake:\/\/|bigquery:\/\/|redshift:\/\//.test(s),
    toolId: "connection-string-parser",
    label: "Connection string",
  },
  {
    test: (s) => /^(\*|[\d\-/,]+)\s+(\*|[\d\-/,]+)\s+(\*|[\d\-/,]+)/.test(s.trim()),
    toolId: "cron-parser",
    label: "Cron expression",
  },
  {
    test: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/.test(s.trim()),
    toolId: "uuid-generator",
    label: "UUID",
  },
  {
    test: (s) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s.trim()),
    toolId: "timestamp-converter",
    label: "ISO 8601 timestamp",
  },
];

export function detectClipboardContent(clipboardText: string): ClipboardDetection | null {
  const trimmed = clipboardText.trim();
  if (!trimmed) return null;

  const rule = CLIPBOARD_RULES.find((item) => item.test(trimmed));
  if (!rule) return null;

  return {
    toolId: rule.toolId,
    label: rule.label,
    content: trimmed,
  };
}

export function detectClipboardForTool(
  toolId: string,
  clipboardText: string,
): string | null {
  const detection = detectClipboardContent(clipboardText);
  if (!detection || detection.toolId !== toolId) return null;
  return detection.content;
}

export async function readClipboardText(): Promise<string> {
  try {
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      return "";
    }
    return (await navigator.clipboard.readText()) ?? "";
  } catch {
    // Permission denied or no user gesture — treat as an empty clipboard.
    return "";
  }
}

export async function writeClipboardText(text: string): Promise<void> {
  if (!text) return;
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return;
  }
  await navigator.clipboard.writeText(text);
}

export function clipboardFingerprint(content: string): string {
  return content.trim();
}
