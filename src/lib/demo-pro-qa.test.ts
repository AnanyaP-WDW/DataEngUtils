import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestLicenseKey, TEST_PUBLIC_JWK } from "../test/license-keys";
import {
  applyWatermark,
  recordCopyExport,
  resetTrialState,
  shouldShowFileTrialBanner,
  shouldShowNudge,
} from "./license";
import { resolveLicenseModalOpen } from "./license-modal";
import { TOOL_COMPONENTS } from "./tool-registry";
import {
  FREE_TOOL_IDS,
  TOOLS,
  getToolTier,
  isToolLocked,
} from "./tools";

const EXPECTED_FREE_TOOL_IDS = [
  "sql-formatter",
  "json-formatter",
  "yaml-json",
  "timestamp-converter",
  "cron-parser",
  "jwt-debugger",
  "regex-tester",
  "base64",
  "url-encode",
  "parquet-inspector",
  "connection-string-parser",
  "uuid-generator",
  "text-diff",
  "jsonl-inspector",
  "hash-generator",
  "data-type-inspector",
  "parquet-row-group-pruner",
  "parquet-to-json",
] as const;

const EXPECTED_PRO_TOOL_IDS = [
  "json-to-ddl",
  "json-to-insert",
  "avro-file-inspector",
  "csv-to-parquet",
  "parquet-to-csv",
  "merge-csvs-to-parquet",
  "avro-schema-validator",
  "test-data-generator",
  "mock-sql-data",
  "csv-to-ddl",
  "dbt-yaml-validator",
  "json-schema-validator",
  "sql-query-explainer",
  "parquet-query",
  "parquet-schema-evolution",
  "parquet-data-profiler",
  "parquet-file-repair",
] as const;

const memory: Record<string, unknown> = {};

vi.mock("./storage", () => ({
  LazyStore: vi.fn(function MockLazyStore() {
    return {
      get: vi.fn(async (key: string) => memory[key]),
      set: vi.fn(async (key: string, value: unknown) => {
        memory[key] = value;
      }),
      save: vi.fn(async () => undefined),
    };
  }),
}));

// Production activation reads the hard-coded key; unit tests swap the trust
// anchor for the committed test key without adding a runtime override.
vi.mock("./license/constants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./license/constants")>();
  const { TEST_PUBLIC_JWK } = await import("../test/license-keys");
  return { ...actual, LICENSE_PUBLIC_JWK: TEST_PUBLIC_JWK };
});

const {
  activateLicense,
  getLicenseState,
} = await import("./license");

function lockedToolIds(licensed: boolean): string[] {
  return TOOLS.filter((tool) => isToolLocked(tool.id, licensed)).map(
    (tool) => tool.id,
  );
}

function unlockedToolIds(licensed: boolean): string[] {
  return TOOLS.filter((tool) => !isToolLocked(tool.id, licensed)).map(
    (tool) => tool.id,
  );
}

describe("MDP_5 demo/pro QA", () => {
  beforeEach(() => {
    for (const key of Object.keys(memory)) {
      delete memory[key];
    }
  });

  describe("inventory completeness", () => {
    it("registers a component for every tool definition", () => {
      expect(TOOLS).toHaveLength(35);
      expect(Object.keys(TOOL_COMPONENTS)).toHaveLength(35);
      for (const tool of TOOLS) {
        expect(TOOL_COMPONENTS[tool.id]).toBeDefined();
      }
    });
  });

  describe("pro mode with a valid test license", () => {
    it("activates offline and unlocks all 35 tools", async () => {
      const key = await createTestLicenseKey({ email: "qa@dataengutils.com" });
      const activated = await activateLicense(key, TEST_PUBLIC_JWK);

      expect(activated.licensed).toBe(true);
      expect(activated.licenseEmail).toBe("qa@dataengutils.com");
      expect((await getLicenseState()).licensed).toBe(true);
      expect(unlockedToolIds(true)).toHaveLength(35);
      expect(lockedToolIds(true)).toEqual([]);
    });

    it("shows no sidebar locks, modal, watermark, or file trial banner", () => {
      expect(lockedToolIds(true)).toEqual([]);
      expect(resolveLicenseModalOpen(true, "nudge")).toBe(false);
      expect(resolveLicenseModalOpen(true, "locked")).toBe(false);
      expect(applyWatermark("output", 100, true)).toBe("output");
      expect(shouldShowNudge(10, true)).toBe(false);
      expect(shouldShowNudge(20, true)).toBe(false);
      expect(shouldShowFileTrialBanner(true)).toBe(false);
    });
  });

  describe("demo mode without a license", () => {
    it("ignores a stored licensed flag that has no signed key", async () => {
      memory.state = { licensed: true, copyCount: 4 };

      const state = await getLicenseState();

      expect(state.licensed).toBe(false);
      expect(state.licenseEmail).toBeNull();
      expect(state.copyCount).toBe(4);
    });

    it("keeps exactly 18 free tools usable and 17 pro tools locked", () => {
      expect([...FREE_TOOL_IDS].sort()).toEqual([...EXPECTED_FREE_TOOL_IDS].sort());
      expect(unlockedToolIds(false).sort()).toEqual(
        [...EXPECTED_FREE_TOOL_IDS].sort(),
      );
      expect(lockedToolIds(false).sort()).toEqual(
        [...EXPECTED_PRO_TOOL_IDS].sort(),
      );
    });

    it("only keeps parquet inspector free among parquet tools", () => {
      expect(getToolTier("parquet-inspector")).toBe("free");
      expect(getToolTier("csv-to-parquet")).toBe("pro");
      expect(getToolTier("parquet-to-csv")).toBe("pro");
      expect(getToolTier("merge-csvs-to-parquet")).toBe("pro");
    });

    it("shows 17 sidebar lock affordances for pro tools", () => {
      expect(lockedToolIds(false)).toHaveLength(17);
    });

    it("still applies demo trial signals on free tools", () => {
      expect(shouldShowFileTrialBanner(false)).toBe(true);
      expect(applyWatermark("output", 30, false)).toContain("DataEngUtils");
      expect(shouldShowNudge(10, false)).toBe(true);
      expect(resolveLicenseModalOpen(false, "locked")).toBe(true);
    });
  });

  describe("dev reset returns the app to demo", () => {
    it("clears license, copy count, and re-locks pro tools after resetTrialState", async () => {
      const key = await createTestLicenseKey();
      await activateLicense(key, TEST_PUBLIC_JWK);
      await recordCopyExport();
      await recordCopyExport();

      const reset = await resetTrialState();
      const persisted = await getLicenseState();

      expect(reset.licensed).toBe(false);
      expect(reset.copyCount).toBe(0);
      expect(reset.licenseKey).toBeNull();
      expect(reset.licenseEmail).toBeNull();
      expect(reset.licenseType).toBeNull();
      expect(persisted).toEqual(reset);
      expect(lockedToolIds(false)).toHaveLength(17);
      expect(unlockedToolIds(false)).toHaveLength(18);
    });
  });
});
