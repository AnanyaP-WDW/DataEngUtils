export type DataTypeMatch = {
  type: string;
  confidence: "high" | "medium" | "low";
  description: string;
};

interface Rule {
  type: string;
  description: string;
  test: (s: string) => boolean;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const RULES: Rule[] = [
  { type: "UUID", description: "RFC 4122 UUID (v1-v8)", test: (s) => UUID_RE.test(s) },
  { type: "IPv4 Address", description: "Dotted-quad IPv4", test: (s) => /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d?\d)$/.test(s) },
  { type: "IPv6 Address", description: "Colon-separated IPv6", test: (s) => s.includes(":") && /^[0-9a-f:]+$/i.test(s) && s.split(":").length >= 3 && !s.includes(".") },
  { type: "URL", description: "HTTP/HTTPS URL", test: (s) => /^https?:\/\/[^\s]+$/.test(s) },
  { type: "Email", description: "RFC 5322 email", test: (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) },
  { type: "ISO 8601 Date", description: "YYYY-MM-DD", test: (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) },
  { type: "ISO 8601 Timestamp", description: "Date and time with timezone", test: (s) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(s) },
  { type: "Unix Timestamp (seconds)", description: "10-digit epoch seconds", test: (s) => /^\d{10}$/.test(s) },
  { type: "Unix Timestamp (ms)", description: "13-digit epoch milliseconds", test: (s) => /^\d{13}$/.test(s) },
  { type: "JWT", description: "JSON Web Token (3-part dot-separated)", test: (s) => /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s) },
  { type: "Base64", description: "Base64-encoded data", test: (s) => s.length >= 4 && /^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length % 4 === 0 },
  { type: "Hex String", description: "Hexadecimal byte string", test: (s) => /^(0x)?[0-9a-f]+$/i.test(s) && s.replace(/^0x/i, "").length % 2 === 0 && s.length >= 2 },
  { type: "MAC Address", description: "Network hardware address", test: (s) => /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(s) },
  { type: "JSON Object", description: "Valid JSON object", test: (s) => s.startsWith("{") && s.endsWith("}") && isValidJson(s) },
  { type: "JSON Array", description: "Valid JSON array", test: (s) => s.startsWith("[") && s.endsWith("]") && isValidJson(s) },
  { type: "Cron Expression", description: "5 or 6 field cron schedule", test: (s) => /^(\*|[\d\-/,]+\s+){4,5}(\*|[\d\-/,]+)$/.test(s.trim()) },
  { type: "Semantic Version", description: "SemVer (MAJOR.MINOR.PATCH)", test: (s) => /^\d+\.\d+\.\d+/.test(s) },
  { type: "Boolean", description: "true/false", test: (s) => /^(true|false|yes|no|1|0)$/i.test(s) },
  { type: "Integer", description: "Whole number", test: (s) => /^-?\d+$/.test(s) },
  { type: "Float", description: "Decimal number", test: (s) => /^-?\d+\.\d+$/.test(s) },
  { type: "String", description: "Plain text (fallback)", test: () => true },
];

function isValidJson(s: string): boolean {
  try { JSON.parse(s); return true; } catch { return false; }
}

export function inspectType(input: string): DataTypeMatch[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  const matches: DataTypeMatch[] = [];
  for (let i = 0; i < RULES.length; i++) {
    if (RULES[i].test(trimmed)) {
      const confidence = i < 3 ? "high" : i < 10 ? "medium" : "low";
      matches.push({ type: RULES[i].type, confidence, description: RULES[i].description });
    }
  }

  // ponytail: last "String" rule always matches, so we always have at least one result
  return matches;
}

export function formatTypeInspection(input: string): string {
  const matches = inspectType(input);
  if (matches.length === 0) return "";

  const lines = matches.map((m) => {
    const icon = m.confidence === "high" ? "●" : m.confidence === "medium" ? "◑" : "○";
    return `${icon} ${m.type} — ${m.description} (${m.confidence} confidence)`;
  });

  return lines.join("\n");
}
