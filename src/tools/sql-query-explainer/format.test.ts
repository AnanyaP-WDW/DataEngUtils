import { describe, expect, it } from "vitest";
import { explainSql } from "./format";

describe("sql query explainer", () => {
  it("explains a simple SELECT", () => {
    const result = explainSql("SELECT id, name FROM users WHERE age > 18");
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("Tables");
    expect(result.output).toContain("users");
    expect(result.output).toContain("id");
    expect(result.output).toContain("name");
  });

  it("detects CTEs", () => {
    const result = explainSql("WITH active_users AS (SELECT * FROM users WHERE active = true) SELECT * FROM active_users");
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("CTEs");
    expect(result.output).toContain("active_users");
  });

  it("detects JOINs", () => {
    const result = explainSql("SELECT a.id, b.name FROM orders a JOIN customers b ON a.customer_id = b.id");
    expect(result.error).toBeUndefined();
    expect(result.output).toContain("orders");
    expect(result.output).toContain("customers");
    expect(result.output).toContain("Joins");
  });

  it("errors on invalid SQL", () => {
    const result = explainSql("SELECT FROM WHERE");
    expect(result.error).toBeDefined();
  });

  it("returns empty for empty input", () => {
    expect(explainSql("").output).toBe("");
  });
});
