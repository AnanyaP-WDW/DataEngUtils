import { LazyStore } from "./storage";
import { importJWK, jwtVerify, type JWTPayload } from "jose";
import {
  LICENSE_PUBLIC_JWK,
  NUDGE_INTERVAL,
  NUDGE_START,
  REVOCATION_CHECK_ENABLED,
  REVOCATION_ENDPOINT,
  WATERMARK_SUFFIX,
  WATERMARK_THRESHOLD,
} from "./license/constants";

export type LicenseType = "personal" | "team";

export interface LicensePayload extends JWTPayload {
  email: string;
  type: LicenseType;
  issued_at: number;
  machine_ids?: string[];
}

export interface LicenseState {
  copyCount: number;
  licensed: boolean;
  licenseKey: string | null;
  licenseEmail: string | null;
  licenseType: LicenseType | null;
  nudgeDismissedPermanently: boolean;
  lastRevocationCheck: number | null;
}

const DEFAULT_STATE: LicenseState = {
  copyCount: 0,
  licensed: false,
  licenseKey: null,
  licenseEmail: null,
  licenseType: null,
  nudgeDismissedPermanently: false,
  lastRevocationCheck: null,
};

const store = new LazyStore("license.json");

async function readState(): Promise<LicenseState> {
  const stored = await store.get<Partial<LicenseState>>("state");
  return { ...DEFAULT_STATE, ...stored };
}

async function writeState(state: LicenseState): Promise<void> {
  await store.set("state", state);
  await store.save();
}

export async function getLicenseState(): Promise<LicenseState> {
  return readState();
}

export async function getCopyCount(): Promise<number> {
  const state = await readState();
  return state.copyCount;
}

export async function isLicensed(): Promise<boolean> {
  const state = await readState();
  return state.licensed;
}

export function applyWatermark(output: string, copyCount: number, licensed: boolean): string {
  if (licensed || copyCount < WATERMARK_THRESHOLD) {
    return output;
  }
  return output + WATERMARK_SUFFIX;
}

export function shouldShowNudge(
  copyCount: number,
  licensed: boolean,
): boolean {
  if (licensed) return false;
  return copyCount >= NUDGE_START && (copyCount - NUDGE_START) % NUDGE_INTERVAL === 0;
}

export function shouldShowFileTrialBanner(licensed: boolean): boolean {
  return !licensed;
}

function normalizeLicenseKeyInput(key: string): string {
  return key.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
}

function formatLicenseVerificationError(error: unknown): string {
  const fallback =
    "License key is invalid, expired, or has been tampered with.";

  if (!(error instanceof Error)) {
    return fallback;
  }

  if (error.message.startsWith("License key")) {
    return error.message;
  }

  const detail = error.message.trim();
  const lower = detail.toLowerCase();

  if (
    lower.includes("ed25519") ||
    lower.includes("not supported") ||
    lower.includes("operation is not supported")
  ) {
    return "License verification is not supported in this browser. Please update to a recent version of Chrome or Firefox.";
  }

  if (import.meta.env.DEV && detail) {
    return `${fallback} (${detail})`;
  }

  return fallback;
}

export async function verifyLicenseKey(key: string): Promise<LicensePayload> {
  const trimmed = normalizeLicenseKeyInput(key);
  if (!trimmed) {
    throw new Error("License key is empty.");
  }

  try {
    const publicKey = await importJWK(LICENSE_PUBLIC_JWK, "EdDSA");
    const { payload } = await jwtVerify(trimmed, publicKey, {
      algorithms: ["EdDSA"],
    });

    const license = payload as LicensePayload;
    if (!license.email || typeof license.email !== "string") {
      throw new Error("License key is missing a valid email claim.");
    }
    if (license.type !== "personal" && license.type !== "team") {
      throw new Error("License key has an invalid license type.");
    }
    if (typeof license.issued_at !== "number") {
      throw new Error("License key is missing an issued_at claim.");
    }

    return license;
  } catch (error) {
    throw new Error(formatLicenseVerificationError(error));
  }
}

export async function activateLicense(key: string): Promise<LicenseState> {
  const payload = await verifyLicenseKey(key);
  const state = await readState();
  const normalizedKey = normalizeLicenseKeyInput(key);

  const next: LicenseState = {
    ...state,
    licensed: true,
    licenseKey: normalizedKey,
    licenseEmail: payload.email,
    licenseType: payload.type,
  };

  await writeState(next);
  return next;
}

export async function deactivateLicense(): Promise<LicenseState> {
  const state = await readState();
  const next: LicenseState = {
    ...state,
    licensed: false,
    licenseKey: null,
    licenseEmail: null,
    licenseType: null,
  };
  await writeState(next);
  return next;
}

export async function recordCopyExport(): Promise<LicenseState> {
  const state = await readState();
  const next: LicenseState = {
    ...state,
    copyCount: state.copyCount + 1,
  };
  await writeState(next);
  return next;
}

export async function dismissNudgePermanently(): Promise<LicenseState> {
  const state = await readState();
  const next: LicenseState = {
    ...state,
    nudgeDismissedPermanently: true,
  };
  await writeState(next);
  return next;
}

export async function resetTrialState(): Promise<LicenseState> {
  await writeState({ ...DEFAULT_STATE });
  return { ...DEFAULT_STATE };
}

export async function maybeCheckRevocation(): Promise<void> {
  if (!REVOCATION_CHECK_ENABLED) return;

  const state = await readState();
  if (!state.licensed || !state.licenseKey) return;

  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  if (state.lastRevocationCheck && now - state.lastRevocationCheck < weekMs) {
    return;
  }

  try {
    const response = await fetch(REVOCATION_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: state.licenseKey }),
    });

    if (response.status === 403) {
      await deactivateLicense();
      return;
    }

    const next = { ...state, lastRevocationCheck: now };
    await writeState(next);
  } catch {
    // Offline-first: ignore network failures until M9 server exists.
  }
}

export async function copyOutputWithLicense(rawOutput: string): Promise<{
  state: LicenseState;
  copiedText: string;
  showNudge: boolean;
}> {
  const state = await recordCopyExport();
  const copiedText = applyWatermark(rawOutput, state.copyCount, state.licensed);
  const showNudge = shouldShowNudge(
    state.copyCount,
    state.licensed,
  );
  return { state, copiedText, showNudge };
}
