import yaml, { YAMLException } from "js-yaml";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { YamlJsonDirection } from "./config";

function yamlError(error: unknown): ToolErrorInfo {
  if (error instanceof YAMLException) {
    return {
      message: error.message,
      line: (error.mark?.line ?? 0) + 1,
      column: (error.mark?.column ?? 0) + 1,
    };
  }
  return {
    message: error instanceof Error ? error.message : "Unable to convert input.",
  };
}

export function convertYamlJson(
  input: string,
  direction: YamlJsonDirection,
): { output?: string; error?: ToolErrorInfo } {
  if (!input.trim()) {
    return { output: "" };
  }

  try {
    if (direction === "yaml-to-json") {
      const parsed = yaml.load(input);
      return { output: JSON.stringify(parsed, null, 2) };
    }

    const parsed: unknown = JSON.parse(input);
    return { output: yaml.dump(parsed, { indent: 2, lineWidth: 120 }) };
  } catch (error) {
    if (direction === "json-to-yaml" && error instanceof SyntaxError) {
      return { error: { message: `Invalid JSON: ${error.message}` } };
    }
    return { error: yamlError(error) };
  }
}
