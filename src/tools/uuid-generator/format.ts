import { validate, version } from "uuid";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { UuidVersion } from "./config";
import { v1 as uuidV1, v4 as uuidV4, v7 as uuidV7 } from "uuid";

export function generateUuids(version: UuidVersion, count: number): string[] {
  const safeCount = Math.min(Math.max(count, 1), 100);
  return Array.from({ length: safeCount }, () => {
    switch (version) {
      case "v1":
        return uuidV1();
      case "v7":
        return uuidV7();
      default:
        return uuidV4();
    }
  });
}

function v1Timestamp(uuid: string): Date {
  const hex = uuid.replace(/-/g, "");
  const timeLow = Number.parseInt(hex.slice(0, 8), 16);
  const timeMid = Number.parseInt(hex.slice(8, 12), 16);
  const timeHi = Number.parseInt(hex.slice(12, 16), 16) & 0x0fff;
  let timestamp = timeHi;
  timestamp = timestamp * 0x10000 + timeMid;
  timestamp = timestamp * 0x100000000 + timeLow;
  const ms = (timestamp - 0x01b21dd213814000) / 10000;
  return new Date(ms);
}

function v7Timestamp(uuid: string): Date {
  const hex = uuid.replace(/-/g, "").slice(0, 12);
  return new Date(Number.parseInt(hex, 16));
}

export function decodeUuid(input: string): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  if (!validate(trimmed)) {
    return { error: { message: "Invalid UUID." } };
  }

  const ver = version(trimmed);
  const lines = [`UUID: ${trimmed}`, `Version: v${ver}`];

  if (ver === 1) {
    lines.push(`Timestamp: ${v1Timestamp(trimmed).toISOString()}`);
  }

  if (ver === 7) {
    lines.push(`Timestamp: ${v7Timestamp(trimmed).toISOString()}`);
  }

  return { output: lines.join("\n") };
}

export function generateUuidOutput(version: UuidVersion, count: number): string {
  return generateUuids(version, count).join("\n");
}
