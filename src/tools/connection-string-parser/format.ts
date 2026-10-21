import type { ToolErrorInfo } from "../../lib/tool-types";
import type { ConnectionDialect, ConnectionFields } from "./config";

function parseQuery(query: string): Record<string, string> {
  const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  return Object.fromEntries(params.entries());
}

function detectDialect(input: string): ConnectionDialect | null {
  const lowered = input.toLowerCase();
  if (lowered.startsWith("postgres://") || lowered.startsWith("postgresql://")) return "postgresql";
  if (lowered.startsWith("mysql://")) return "mysql";
  if (lowered.startsWith("redshift://")) return "redshift";
  if (lowered.startsWith("snowflake://")) return "snowflake";
  if (lowered.startsWith("bigquery://")) return "bigquery";
  if (lowered.startsWith("mongodb://") || lowered.startsWith("mongodb+srv://")) return "mongodb";
  if (lowered.startsWith("redis://") || lowered.startsWith("rediss://")) return "redis";
  if (lowered.startsWith("clickhouse://") || lowered.startsWith("clickhouse+http://")) return "clickhouse";
  if (lowered.startsWith("jdbc:databricks://")) return "databricks";
  if (/^[\w.-]+:\d+(?:,[\w.-]+:\d+)*$/.test(input.trim())) return "kafka";
  return null;
}

function parseUrlLike(input: string, dialect: ConnectionDialect): ConnectionFields {
  const url = new URL(input.replace(/^jdbc:/, "http://").replace(/^clickhouse\+http:\/\//, "http://"));
  const extras = parseQuery(url.search);
  const ssl =
    extras.sslmode ??
    extras.ssl ??
    (url.protocol.endsWith("s") ? "true" : "false");

  return {
    dialect,
    host: url.hostname,
    port: url.port || defaultPort(dialect),
    database: url.pathname.replace(/^\//, ""),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl,
    extras,
    raw: input,
  };
}

function defaultPort(dialect: ConnectionDialect): string {
  switch (dialect) {
    case "mysql":
      return "3306";
    case "redis":
      return "6379";
    case "clickhouse":
      return "8123";
    case "mongodb":
      return "27017";
    case "postgresql":
    case "redshift":
      return "5432";
    default:
      return "";
  }
}

function parseSnowflake(input: string): ConnectionFields {
  const url = new URL(input);
  const extras = parseQuery(url.search);
  const [database, schema = "PUBLIC"] = url.pathname.replace(/^\//, "").split("/");
  return {
    dialect: "snowflake",
    host: url.hostname,
    port: url.port || "443",
    database,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: "true",
    extras: { ...extras, schema },
    raw: input,
  };
}

function parseBigQuery(input: string): ConnectionFields {
  const url = new URL(input);
  const extras = parseQuery(url.search);
  return {
    dialect: "bigquery",
    host: "bigquery.googleapis.com",
    port: "443",
    database: url.pathname.replace(/^\//, ""),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: "true",
    extras,
    raw: input,
  };
}

function parseKafka(input: string): ConnectionFields {
  const [first] = input.split(",");
  const [host, port = "9092"] = first.split(":");
  return {
    dialect: "kafka",
    host,
    port,
    database: "",
    user: "",
    password: "",
    ssl: "false",
    extras: { bootstrap: input },
    raw: input,
  };
}

function parseDatabricks(input: string): ConnectionFields {
  const stripped = input.replace(/^jdbc:databricks:\/\//, "https://");
  const url = new URL(stripped);
  const extras = parseQuery(url.search);
  return {
    dialect: "databricks",
    host: url.hostname,
    port: url.port || "443",
    database: extras.httpPath ?? url.pathname.replace(/^\//, ""),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: "true",
    extras,
    raw: input,
  };
}

export function parseConnectionString(input: string): {
  fields?: ConnectionFields;
  warnings: string[];
  error?: ToolErrorInfo;
} {
  const trimmed = input.trim();
  if (!trimmed) return { warnings: [] };

  try {
    const dialect = detectDialect(trimmed);
    if (!dialect) {
      return {
        warnings: [],
        error: { message: "Unsupported or unrecognized connection string format." },
      };
    }

    let fields: ConnectionFields;
    switch (dialect) {
      case "snowflake":
        fields = parseSnowflake(trimmed);
        break;
      case "bigquery":
        fields = parseBigQuery(trimmed);
        break;
      case "kafka":
        fields = parseKafka(trimmed);
        break;
      case "databricks":
        fields = parseDatabricks(trimmed);
        break;
      default:
        fields = parseUrlLike(trimmed, dialect);
    }

    const warnings: string[] = [];
    if (fields.password) {
      warnings.push("Password is present in the connection string URL.");
    }
    if (
      fields.ssl !== "require" &&
      fields.ssl !== "true" &&
      fields.host &&
      !["localhost", "127.0.0.1"].includes(fields.host)
    ) {
      warnings.push("SSL/TLS is not explicitly enabled for a non-loopback host.");
    }

    return { fields, warnings };
  } catch (error) {
    return {
      warnings: [],
      error: {
        message: error instanceof Error ? error.message : "Unable to parse connection string.",
      },
    };
  }
}

export function rebuildConnectionString(fields: ConnectionFields): string {
  const password = fields.password ? `:${encodeURIComponent(fields.password)}` : "";
  const user = fields.user ? encodeURIComponent(fields.user) : "";
  const auth = user ? `${user}${password}@` : "";

  switch (fields.dialect) {
    case "kafka":
      return fields.extras.bootstrap || `${fields.host}:${fields.port}`;
    case "snowflake": {
      const schema = fields.extras.schema ?? "PUBLIC";
      const params = new URLSearchParams(fields.extras);
      params.delete("schema");
      const query = params.toString();
      return `snowflake://${auth}${fields.host}/${fields.database}/${schema}${query ? `?${query}` : ""}`;
    }
    case "bigquery": {
      const params = new URLSearchParams(fields.extras);
      const query = params.toString();
      return `bigquery://${auth}${fields.database}${query ? `?${query}` : ""}`;
    }
    case "databricks": {
      const params = new URLSearchParams(fields.extras);
      if (fields.database) params.set("httpPath", fields.database);
      const query = params.toString();
      return `jdbc:databricks://${auth}${fields.host}${fields.port ? `:${fields.port}` : ""}/${query ? `?${query}` : ""}`;
    }
    case "redis": {
      const protocol = fields.ssl === "true" ? "rediss" : "redis";
      const auth = fields.password
        ? fields.user
          ? `${encodeURIComponent(fields.user)}:${encodeURIComponent(fields.password)}@`
          : `:${encodeURIComponent(fields.password)}@`
        : fields.user
          ? `${encodeURIComponent(fields.user)}@`
          : "";
      return `${protocol}://${auth}${fields.host}:${fields.port || "6379"}/${fields.database}`;
    }
    case "clickhouse": {
      const params = new URLSearchParams(fields.extras);
      const query = params.toString();
      return `clickhouse://${auth}${fields.host}:${fields.port || "8123"}/${fields.database}${query ? `?${query}` : ""}`;
    }
    default: {
      const params = new URLSearchParams(fields.extras);
      if (fields.ssl) params.set("sslmode", fields.ssl);
      const query = params.toString();
      const protocol =
        fields.dialect === "postgresql"
          ? "postgresql"
          : fields.dialect === "mysql"
            ? "mysql"
            : fields.dialect;
      return `${protocol}://${auth}${fields.host}:${fields.port || defaultPort(fields.dialect)}/${fields.database}${query ? `?${query}` : ""}`;
    }
  }
}

export function formatConnectionOutput(
  fields: ConnectionFields,
  warnings: string[],
  rebuilt: string,
  revealPassword: boolean,
): string {
  const password = revealPassword ? fields.password : fields.password ? "••••••••" : "";
  const rebuiltSafe =
    !revealPassword && fields.password
      ? rebuilt.replace(encodeURIComponent(fields.password), "••••••••")
      : rebuilt;
  const lines = [
    `Dialect: ${fields.dialect}`,
    `Host: ${fields.host}`,
    `Port: ${fields.port}`,
    `Database: ${fields.database}`,
    `User: ${fields.user}`,
    `Password: ${password}`,
    `SSL: ${fields.ssl}`,
    `Extras: ${JSON.stringify(fields.extras, null, 2)}`,
  ];

  if (warnings.length > 0) {
    lines.push("", "Warnings:", ...warnings.map((warning) => `- ${warning}`));
  }

  lines.push("", "Rebuilt URL:", rebuiltSafe);
  return lines.join("\n");
}
