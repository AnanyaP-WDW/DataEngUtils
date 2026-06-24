import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { formatISO, isValid, parseISO } from "date-fns";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { AppTimezone } from "./config";

export interface TimestampResult {
  lines: string[];
}

function parseInput(input: string): Date | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^\d{10}$/.test(trimmed)) {
    return new Date(Number(trimmed) * 1000);
  }
  if (/^\d{13}$/.test(trimmed)) {
    return new Date(Number(trimmed));
  }
  if (/^\d{16}$/.test(trimmed)) {
    return new Date(Number(trimmed) / 1000);
  }

  const iso = parseISO(trimmed);
  if (isValid(iso)) return iso;

  const asNumber = Number(trimmed);
  if (!Number.isNaN(asNumber)) {
    const millis = trimmed.length <= 10 ? asNumber * 1000 : asNumber;
    const date = new Date(millis);
    return isValid(date) ? date : null;
  }

  return null;
}

export function convertTimestamp(
  input: string,
  timezone: AppTimezone,
): { result?: TimestampResult; error?: ToolErrorInfo } {
  if (!input.trim()) return { result: { lines: [] } };

  const date = parseInput(input);
  if (!date || !isValid(date)) {
    return { error: { message: "Unable to parse timestamp input." } };
  }

  const utc = date.toISOString();
  const zoned = toZonedTime(date, timezone);
  const lines = [
    `Unix seconds: ${Math.floor(date.getTime() / 1000)}`,
    `Unix milliseconds: ${date.getTime()}`,
    `Unix microseconds: ${date.getTime() * 1000}`,
    `ISO 8601 (UTC): ${utc}`,
    `ISO 8601 (${timezone}): ${formatInTimeZone(date, timezone, "yyyy-MM-dd'T'HH:mm:ssXXX")}`,
    `Local (${timezone}): ${formatInTimeZone(date, timezone, "yyyy-MM-dd HH:mm:ss zzz")}`,
    `UTC formatted: ${formatISO(date)}`,
    `Zoned components: ${format(zoned)}`,
  ];

  return { result: { lines } };
}

function format(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}`;
}

export function convertIsoToTimezone(
  isoInput: string,
  timezone: AppTimezone,
): { result?: TimestampResult; error?: ToolErrorInfo } {
  const date = parseISO(isoInput.trim());
  if (!isValid(date)) {
    return { error: { message: "Invalid ISO 8601 timestamp." } };
  }

  const asUtc = fromZonedTime(toZonedTime(date, timezone), timezone);
  return convertTimestamp(String(asUtc.getTime()), timezone);
}

export function formatTimestampOutput(result: TimestampResult): string {
  return result.lines.join("\n");
}

// DST helpers used in tests
export function zonedHour(isoUtc: string, timezone: AppTimezone): number {
  const date = parseISO(isoUtc);
  return Number(formatInTimeZone(date, timezone, "H"));
}
