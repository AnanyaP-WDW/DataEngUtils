import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSampleFiles, SAMPLES, sampleUrl } from "./samples";

const SAMPLES_DIR = path.resolve(process.cwd(), "public/samples");

describe("samples", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("references existing non-empty files in public/samples", () => {
    const ids = new Set<string>();
    for (const spec of Object.values(SAMPLES)) {
      expect(ids.has(spec.id)).toBe(false);
      ids.add(spec.id);
      expect(spec.files.length).toBeGreaterThan(0);

      for (const file of spec.files) {
        const filePath = path.join(SAMPLES_DIR, file.name);
        expect(existsSync(filePath), `missing sample file: ${filePath}`).toBe(true);
        const size = statSync(filePath).size;
        expect(size, `empty sample file: ${filePath}`).toBeGreaterThan(0);
        // Keep the bundled samples lightweight.
        expect(size, `oversized sample file: ${filePath}`).toBeLessThan(64 * 1024);
      }
    }
  });

  it("builds same-origin sample URLs with normalized base path", () => {
    expect(sampleUrl("orders.parquet", "/")).toBe("/samples/orders.parquet");
    expect(sampleUrl("orders.parquet", "/app")).toBe("/app/samples/orders.parquet");
    expect(sampleUrl("orders.parquet", "/app/")).toBe("/app/samples/orders.parquet");
  });

  it("wraps fetched bytes in File objects with expected names and types", async () => {
    const payload = new Uint8Array([0x50, 0x41, 0x52, 0x31]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        arrayBuffer: async () => payload.buffer.slice(0),
      }),
    );

    const files = await loadSampleFiles(SAMPLES.ordersParquet);
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe("orders.parquet");
    expect(files[0].size).toBe(4);
    expect(files[0].type).toBe("application/vnd.apache.parquet");
  });

  it("throws a clear error when a sample fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }),
    );

    await expect(loadSampleFiles(SAMPLES.eventsAvro)).rejects.toThrow(
      "Failed to fetch sample events.avro (404)",
    );
  });
});
