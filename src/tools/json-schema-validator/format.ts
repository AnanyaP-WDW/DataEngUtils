import type { ToolErrorInfo } from "../../lib/tool-types";

interface ValidationError {
  path: string;
  message: string;
}

function validateValue(value: unknown, schema: unknown, path: string, errors: ValidationError[]): void {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) {
    return;
  }

  const s = schema as Record<string, unknown>;

  if (s.$ref) {
    return; // ponytail: $ref resolution needs full schema context; skip for now
  }

  if (s.type !== undefined) {
    validateType(value, s.type, path, errors);
  }

  if (s.enum !== undefined) {
    if (!Array.isArray(s.enum) || !s.enum.includes(value)) {
      errors.push({ path, message: `must be one of: ${JSON.stringify(s.enum)}` });
    }
  }

  if (s.const !== undefined && value !== s.const) {
    errors.push({ path, message: `must be ${JSON.stringify(s.const)}` });
  }

  if (typeof value === "string") {
    if (typeof s.minLength === "number" && value.length < s.minLength) {
      errors.push({ path, message: `string length ${value.length} < minLength ${s.minLength}` });
    }
    if (typeof s.maxLength === "number" && value.length > s.maxLength) {
      errors.push({ path, message: `string length ${value.length} > maxLength ${s.maxLength}` });
    }
    if (typeof s.pattern === "string") {
      try {
        if (!new RegExp(s.pattern).test(value)) {
          errors.push({ path, message: `does not match pattern /${s.pattern}/` });
        }
      } catch {
        // ponytail: invalid regex in schema — skip
      }
    }
  }

  if (typeof value === "number") {
    if (typeof s.minimum === "number" && value < s.minimum) {
      errors.push({ path, message: `${value} < minimum ${s.minimum}` });
    }
    if (typeof s.maximum === "number" && value > s.maximum) {
      errors.push({ path, message: `${value} > maximum ${s.maximum}` });
    }
    if (typeof s.exclusiveMinimum === "number" && value <= s.exclusiveMinimum) {
      errors.push({ path, message: `${value} <= exclusiveMinimum ${s.exclusiveMinimum}` });
    }
    if (typeof s.exclusiveMaximum === "number" && value >= s.exclusiveMaximum) {
      errors.push({ path, message: `${value} >= exclusiveMaximum ${s.exclusiveMaximum}` });
    }
  }

  if (Array.isArray(value) && s.items !== undefined) {
    if (typeof s.minItems === "number" && value.length < s.minItems) {
      errors.push({ path, message: `array length ${value.length} < minItems ${s.minItems}` });
    }
    if (typeof s.maxItems === "number" && value.length > s.maxItems) {
      errors.push({ path, message: `array length ${value.length} > maxItems ${s.maxItems}` });
    }
    for (let i = 0; i < value.length; i++) {
      validateValue(value[i], s.items, `${path}[${i}]`, errors);
    }
  }

  if (typeof value === "object" && value !== null && !Array.isArray(value) && s.properties !== undefined) {
    const obj = value as Record<string, unknown>;
    const props = s.properties as Record<string, unknown>;
    const required = Array.isArray(s.required) ? s.required : [];

    for (const req of required) {
      if (typeof req === "string" && !(req in obj)) {
        errors.push({ path: `${path}.${req}`, message: "required property is missing" });
      }
    }

    for (const [key, val] of Object.entries(obj)) {
      if (props[key] !== undefined) {
        validateValue(val, props[key], `${path}.${key}`, errors);
      } else if (s.additionalProperties === false) {
        errors.push({ path: `${path}.${key}`, message: "additional property not allowed" });
      }
    }
  }
}

function validateType(value: unknown, type: unknown, path: string, errors: ValidationError[]): void {
  if (Array.isArray(type)) {
    const before = errors.length;
    for (const t of type) {
      const temp: ValidationError[] = [];
      validateType(value, t, path, temp);
      if (temp.length === 0) return; // any match is OK
    }
    if (errors.length === before) {
      errors.push({ path, message: `value does not match any type in ${JSON.stringify(type)}` });
    }
    return;
  }
  if (typeof type !== "string") return;

  const jsType = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
  const checks: Record<string, boolean> = {
    string: jsType === "string",
    number: jsType === "number",
    integer: jsType === "number" && Number.isInteger(value),
    boolean: jsType === "boolean",
    null: value === null,
    array: Array.isArray(value),
    object: typeof value === "object" && value !== null && !Array.isArray(value),
  };

  if (checks[type] === false) {
    errors.push({ path, message: `expected ${type}, got ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}` });
  }
}

export function validateJsonSchema(input: string): { output?: string; error?: ToolErrorInfo } {
  const trimmed = input.trim();
  if (!trimmed) return { output: "" };

  const separator = trimmed.includes("\n---\n")
    ? "\n---\n"
    : trimmed.includes("\n---schema---\n")
      ? "\n---schema---\n"
      : null;

  if (!separator) {
    return {
      error: {
        message: 'Input must contain a "---" separator between schema and data.\n\nExample:\n{\n  "type": "object",\n  "required": ["name"]\n}\n---\n{"name": "test"}',
      },
    };
  }

  const [schemaPart, dataPart] = trimmed.split(separator);
  let schema: unknown, data: unknown;

  try {
    schema = JSON.parse(schemaPart.trim());
  } catch (e) {
    return { error: { message: `Schema is not valid JSON: ${e instanceof Error ? e.message : ""}` } };
  }
  try {
    data = JSON.parse(dataPart.trim());
  } catch (e) {
    return { error: { message: `Data is not valid JSON: ${e instanceof Error ? e.message : ""}` } };
  }

  const errors: ValidationError[] = [];
  validateValue(data, schema, "$", errors);

  if (errors.length === 0) {
    return { output: "✅ Valid — data matches the schema." };
  }

  const lines = [`❌ ${errors.length} validation error(s):`];
  for (const e of errors) {
    lines.push(`  ${e.path}: ${e.message}`);
  }
  return { output: lines.join("\n") };
}
