import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  initSync,
  csv_to_parquet,
  inspect_avro,
  inspect_parquet,
  parquet_to_csv,
  parquet_to_json,
  prune_row_groups,
  query_parquet,
} from "../wasm/pkg/dataengutils_engine.js";

function fixture(path: string): Buffer {
  return readFileSync(new URL(`../e2e/fixtures/${path}`, import.meta.url));
}

beforeAll(() => {
  const wasm = readFileSync(
    new URL("../wasm/pkg/dataengutils_engine_bg.wasm", import.meta.url),
  );
  initSync({ module: wasm });
});

describe("wasm engine integration", () => {
  it("inspects a parquet file", () => {
    const result = inspect_parquet(
      "people_snappy.parquet",
      fixture("parquet/people_snappy.parquet"),
    );
    expect(result.row_count).toBe(5);
    expect(result.fields[0]).toEqual({ name: "id", dtype: "i64", nullable: true });
    expect(result.fields[3]).toEqual({ name: "city", dtype: "str", nullable: true });
    expect(result.preview.rows[0]).toEqual(["1", '"Alice"', "30", '"London"']);
  });

  it("converts csv to parquet and reads the bytes back", () => {
    const output = csv_to_parquet(fixture("csv/people.csv"), true, null, 0, "gzip");
    expect(output.rowCount).toBe(5);
    expect(output.columnCount).toBe(4);
    expect(output.bytes).toBeInstanceOf(Uint8Array);

    const roundtrip = inspect_parquet("people.parquet", output.bytes);
    expect(roundtrip.row_count).toBe(5);
    expect(roundtrip.column_stats[0].compression).toEqual(["Gzip"]);
  });

  it("projects parquet to csv", () => {
    const output = parquet_to_csv(
      fixture("parquet/people_snappy.parquet"),
      ["id", "name"],
      null,
      ",",
    );
    const text = new TextDecoder().decode(output.bytes);
    expect(output.columnCount).toBe(2);
    expect(text.split("\n")[0]).toBe("id,name");
  });

  it("inspects avro and throws typed errors", () => {
    const result = inspect_avro("events.avro", fixture("avro/events.avro"));
    expect(result.record_count).toBe(2);
    expect(result.fields[2].dtype).toBe("null | string");

    expect(() => inspect_avro("broken.avro", new Uint8Array([1, 2, 3]))).toThrow();
  });

  it("queries and prunes row groups", () => {
    const result = query_parquet(
      "people_snappy.parquet",
      fixture("parquet/people_snappy.parquet"),
      JSON.stringify({
        filter: { type: "cmp", column: "age", op: "gt", value: { kind: "int", value: 30 } },
      }),
    );
    expect(result.matched_rows).toBe(2);
    expect(result.rows[0][0]).toBe("3");

    const prune = prune_row_groups(
      fixture("parquet/multi_row_group.parquet"),
      JSON.stringify({
        type: "cmp",
        column: "id",
        op: "gt",
        value: { kind: "int", value: 4 },
      }),
    );
    expect(prune.pruned).toBe(2);
    expect(prune.scanned).toBe(1);
  });

  it("exports parquet to json", () => {
    const output = parquet_to_json(fixture("parquet/people_snappy.parquet"), "rows");
    const rows = JSON.parse(new TextDecoder().decode(output.bytes));
    expect(rows).toHaveLength(5);
    expect(rows[0].name).toBe("Alice");
  });
});
