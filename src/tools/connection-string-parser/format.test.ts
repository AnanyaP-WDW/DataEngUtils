import { describe, expect, it } from "vitest";
import { CONNECTION_DIALECTS } from "./config";
import {
  formatConnectionOutput,
  parseConnectionString,
  rebuildConnectionString,
} from "./format";

const SAMPLES: Record<(typeof CONNECTION_DIALECTS)[number], string> = {
  postgresql: "postgresql://user:secret@localhost:5432/app?sslmode=require",
  mysql: "mysql://user:secret@localhost:3306/app",
  redshift: "redshift://user:secret@cluster.example.com:5439/warehouse",
  snowflake: "snowflake://user:secret@xy12345/us-east-1/ANALYTICS/PUBLIC?warehouse=WH",
  bigquery: "bigquery://service@my-project/dataset?location=US",
  mongodb: "mongodb://user:secret@localhost:27017/app",
  kafka: "broker1:9092,broker2:9092",
  redis: "redis://:secret@localhost:6379/0",
  clickhouse: "clickhouse://default:secret@localhost:8123/default",
  databricks: "jdbc:databricks://adb.example.com:443/default;httpPath=/sql/1.0/warehouses/abc",
};

describe("connection string parser", () => {
  it.each(CONNECTION_DIALECTS)("round-trips %s connection strings", (dialect) => {
    const parsed = parseConnectionString(SAMPLES[dialect]);
    expect(parsed.error).toBeUndefined();
    expect(parsed.fields?.dialect).toBe(dialect);

    const rebuilt = rebuildConnectionString(parsed.fields!);
    const reparsed = parseConnectionString(rebuilt);
    expect(reparsed.error).toBeUndefined();
    expect(reparsed.fields?.host).toBe(parsed.fields?.host);
    expect(reparsed.fields?.port).toBe(parsed.fields?.port);
    expect(reparsed.fields?.user).toBe(parsed.fields?.user);
    expect(reparsed.fields?.password).toBe(parsed.fields?.password);
  });

  it("keeps the password out of the rebuilt URL until it is revealed", () => {
    const parsed = parseConnectionString(SAMPLES.postgresql);
    const rebuilt = rebuildConnectionString(parsed.fields!);

    const masked = formatConnectionOutput(
      parsed.fields!,
      parsed.warnings,
      rebuilt,
      false,
    );
    expect(masked).toContain("Password: ••••••••");
    expect(masked).not.toContain("secret");

    const revealed = formatConnectionOutput(
      parsed.fields!,
      parsed.warnings,
      rebuilt,
      true,
    );
    expect(revealed).toContain("Password: secret");
    expect(revealed).toContain("secret@");
  });
});
