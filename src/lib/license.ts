import { LazyStore } from "./storage";
import { importJWK, jwtVerify, type JWK, type JWTPayload } from "jose";
import { track } from "./telemetry";
import {
  LICENSE_PUBLIC_JWK,
  NUDGE_INTERVAL,
  NUDGE_START,
  REVOCATION_ENDPOINT,
  REVOCATION_INTERVAL_MS,
  REVOCATION_TIMEOUT_MS,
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
  /** SHA-256 of keys the revocation endpoint has rejected, so re-pasting can't bypass it. */
  revokedHashes: string[];
}

const DEFAULT_STATE: LicenseState = {
  copyCount: 0,
  licensed: false,
  licenseKey: null,
  licenseEmail: null,
  licenseType: null,
  nudgeDismissedPermanently: false,
  lastRevocationCheck: null,
  revokedHashes: [],
};

const store = new LazyStore("license.json");

function normalizeLicenseKeyInput(key: string): string {
  return key.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
}

async function hashLicenseKey(key: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizeLicenseKeyInput(key));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Read state and derive `licensed` from the signed key — never from the stored
 * boolean. A tampered/rotated key, or a key the revocation endpoint rejected,
 * falls back to Demo without losing the copy count.
 */
async function readState(): Promise<LicenseState> {
  const stored = (await store.get<Partial<LicenseState>>("state")) ?? {};
  const base: LicenseState = {
    ...DEFAULT_STATE,
    copyCount:
      typeof stored.copyCount === "number" ? stored.copyCount : 0,
    nudgeDismissedPermanently: stored.nudgeDismissedPermanently === true,
    lastRevocationCheck:
      typeof stored.lastRevocationCheck === "number"
        ? stored.lastRevocationCheck
        : null,
    revokedHashes: Array.isArray(stored.revokedHashes)
      ? stored.revokedHashes.filter((hash) => typeof hash === "string")
      : [],
  };

  if (!stored.licenseKey || typeof stored.licenseKey !== "string") {
    return base;
  }

  const licenseKey = normalizeLicenseKeyInput(stored.licenseKey);
  try {
    const payload = await verifyLicenseKey(licenseKey);
    if (base.revokedHashes.length > 0) {
      const hash = await hashLicenseKey(licenseKey).catch(() => null);
      if (hash && base.revokedHashes.includes(hash)) return base;
    }
    return {
      ...base,
      licensed: true,
      licenseKey,
      licenseEmail: payload.email,
      licenseType: payload.type,
    };
  } catch {
    return base;
  }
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

export async function verifyLicenseKey(
  key: string,
  publicJwk: JWK = LICENSE_PUBLIC_JWK,
): Promise<LicensePayload> {
  const trimmed = normalizeLicenseKeyInput(key);
  if (!trimmed) {
    throw new Error("License key is empty.");
  }

  try {
    const publicKey = await importJWK(publicJwk, "EdDSA");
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

export async function activateLicense(
  key: string,
  publicJwk: JWK = LICENSE_PUBLIC_JWK,
): Promise<LicenseState> {
  try {
    const payload = await verifyLicenseKey(key, publicJwk);
    const state = await readState();
    const normalizedKey = normalizeLicenseKeyInput(key);

    const hash = await hashLicenseKey(normalizedKey).catch(() => null);
    if (hash && state.revokedHashes.includes(hash)) {
      throw new Error("License key has been revoked.");
    }

    const next: LicenseState = {
      ...state,
      licensed: true,
      licenseKey: normalizedKey,
      licenseEmail: payload.email,
      licenseType: payload.type,
    };

    await writeState(next);
    track("Licence Activated");
    return next;
  } catch (error) {
    track("Licence Failed");
    throw error;
  }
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

/**
 * Refund/cancel revocation. Sends only a SHA-256 hash of the key, at most once
 * per day, and fails open: an offline or broken endpoint must never lock a
 * paying customer out. Revoked keys are blacklisted locally so re-pasting the
 * same key does not re-enable Pro.
 */
export async function maybeCheckRevocation(): Promise<void> {
  const state = await readState();
  if (!state.licensed || !state.licenseKey) return;

  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  const now = Date.now();
  if (
    state.lastRevocationCheck &&
    now - state.lastRevocationCheck < REVOCATION_INTERVAL_MS
  ) {
    return;
  }

  const hash = await hashLicenseKey(state.licenseKey).catch(() => null);
  if (!hash) return;

  try {
    const response = await fetch(REVOCATION_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hash }),
      credentials: "omit",
      signal: AbortSignal.timeout(REVOCATION_TIMEOUT_MS),
    });

    if (!response.ok && response.status !== 403) return;

    // The licence may have been replaced while the request was in flight.
    const latest = await readState();
    if (latest.licenseKey !== state.licenseKey) return;

    if (response.status === 403) {
      await revokeLocally(latest, hash, now);
      return;
    }

    const body = (await response.json().catch(() => null)) as
      | { revoked?: unknown }
      | null;
    if (body?.revoked === true) {
      await revokeLocally(latest, hash, now);
      return;
    }

    await writeState({ ...latest, lastRevocationCheck: now });
  } catch {
    // Offline-first: transient failures leave the licence untouched.
  }
}

async function revokeLocally(
  state: LicenseState,
  hash: string,
  now: number,
): Promise<void> {
  await writeState({
    ...state,
    licensed: false,
    licenseKey: null,
    licenseEmail: null,
    licenseType: null,
    lastRevocationCheck: now,
    revokedHashes: [...new Set([...state.revokedHashes, hash])],
  });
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
