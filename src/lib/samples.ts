/**
 * Bundled 1-click sample files served from same-origin `public/samples/`
 * (and precached by the PWA service worker so samples work offline too).
 *
 * Regenerate with: `cargo run --manifest-path wasm/Cargo.toml --example generate_samples`
 */
import { track } from "./telemetry";

export interface SampleFileSpec {
  /** Filename inside `public/samples/` and display name of the resulting File. */
  name: string;
  /** MIME type passed to `new File(...)`. */
  mime: string;
}

export interface SampleSpec {
  /** Stable identifier reported to opt-in analytics (never user data). */
  id: string;
  /** Short human description shown next to the Load sample button. */
  description: string;
  /** Button label (defaults to "Load sample file" or "Load sample files"). */
  buttonLabel?: string;
  files: readonly SampleFileSpec[];
}

const PARQUET_MIME = "application/vnd.apache.parquet";
const AVRO_MIME = "application/avro";
const CSV_MIME = "text/csv";

export const SAMPLES = {
  ordersParquet: {
    id: "orders-parquet",
    description: "orders.parquet (200 rows · 4 row groups)",
    files: [{ name: "orders.parquet", mime: PARQUET_MIME }],
  },
  damagedParquet: {
    id: "orders-damaged-parquet",
    description: "orders_damaged.parquet (3 row groups · 1 corrupt)",
    files: [{ name: "orders_damaged.parquet", mime: PARQUET_MIME }],
  },
  schemaEvolution: {
    id: "users-schema-evolution",
    description: "users_v1.parquet → users_v2.parquet",
    buttonLabel: "Load sample pair",
    files: [
      { name: "users_v1.parquet", mime: PARQUET_MIME },
      { name: "users_v2.parquet", mime: PARQUET_MIME },
    ],
  },
  eventsAvro: {
    id: "events-avro",
    description: "events.avro (25 records · nullable unions)",
    files: [{ name: "events.avro", mime: AVRO_MIME }],
  },
  salesCsv: {
    id: "sales-q1-csv",
    description: "sales_q1.csv (12 rows)",
    files: [{ name: "sales_q1.csv", mime: CSV_MIME }],
  },
  mergeCsvs: {
    id: "sales-merge-csvs",
    description: "sales_q1.csv + sales_q2.csv (extra column in Q2)",
    buttonLabel: "Load sample CSVs",
    files: [
      { name: "sales_q1.csv", mime: CSV_MIME },
      { name: "sales_q2.csv", mime: CSV_MIME },
    ],
  },
} as const satisfies Record<string, SampleSpec>;

export type SampleKey = keyof typeof SAMPLES;

export function sampleUrl(name: string, baseUrl = import.meta.env.BASE_URL ?? "/"): string {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}samples/${name}`;
}

/**
 * Fetch all files in a sample spec from same-origin `public/samples/` and wrap
 * them as browser `File` objects so every file tool treats them identically to
 * user-dropped files.
 */
export async function loadSampleFiles(
  sample: SampleSpec,
  signal?: AbortSignal,
): Promise<File[]> {
  const loaded = await Promise.all(
    sample.files.map(async (entry) => {
      const response = await fetch(sampleUrl(entry.name), { signal });
      if (!response.ok) {
        throw new Error(`Failed to fetch sample ${entry.name} (${response.status})`);
      }
      const buffer = await response.arrayBuffer();
      return new File([buffer], entry.name, {
        type: entry.mime,
        lastModified: 0,
      });
    }),
  );
  track("Sample Loaded", { sample: sample.id });
  return loaded;
}
