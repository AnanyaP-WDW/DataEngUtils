import type { ToolErrorInfo } from "../../lib/tool-types";

export interface JsonlLineResult {
  line: number;
  valid: boolean;
  preview: string;
  error?: string;
}

export interface JsonlInspectResult {
  totalLines: number;
  validLines: number;
  invalidLines: number;
  lines: JsonlLineResult[];
}

export function inspectJsonl(input: string): { result?: JsonlInspectResult; error?: ToolErrorInfo } {
  if (!input.trim()) {
    return {
      result: {
        totalLines: 0,
        validLines: 0,
        invalidLines: 0,
        lines: [],
      },
    };
  }

  const rawLines = input.split("\n");
  const lines: JsonlLineResult[] = rawLines.map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return { line: index + 1, valid: true, preview: "(empty line)" };
    }

    try {
      const parsed: unknown = JSON.parse(trimmed);
      return {
        line: index + 1,
        valid: true,
        preview: JSON.stringify(parsed),
      };
    } catch (error) {
      return {
        line: index + 1,
        valid: false,
        preview: trimmed.slice(0, 120),
        error: error instanceof Error ? error.message : "Invalid JSON",
      };
    }
  });

  const validLines = lines.filter((line) => line.valid && line.preview !== "(empty line)").length;
  const invalidLines = lines.filter((line) => !line.valid).length;

  return {
    result: {
      totalLines: lines.length,
      validLines,
      invalidLines,
      lines,
    },
  };
}

export function formatJsonlOutput(result: JsonlInspectResult): string {
  const header = [
    `Total lines: ${result.totalLines}`,
    `Valid records: ${result.validLines}`,
    `Invalid records: ${result.invalidLines}`,
    "",
    "Preview:",
  ];

  const body = result.lines.map((line) => {
    if (!line.valid) {
      return `Line ${line.line}: INVALID - ${line.error}`;
    }
    return `Line ${line.line}: ${line.preview}`;
  });

  return [...header, ...body].join("\n");
}
