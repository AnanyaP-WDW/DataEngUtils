import type { ToolErrorInfo } from "../../lib/tool-types";
import type { RegexOptions } from "./config";

export interface RegexMatch {
  match: string;
  index: number;
  line: number;
  groups: string[];
  namedGroups: Record<string, string>;
}

export interface RegexResult {
  matches: RegexMatch[];
  replaced?: string;
  highlighted: Array<{ text: string; match: boolean }>;
}

function lineNumberAt(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

export function runRegexTest(
  input: string,
  options: RegexOptions,
): { result?: RegexResult; error?: ToolErrorInfo } {
  if (!options.pattern.trim()) {
    return { error: { message: "Regex pattern is required." } };
  }

  try {
    const regex = new RegExp(options.pattern, options.flags);
    const matches: RegexMatch[] = [];
    const highlighted: Array<{ text: string; match: boolean }> = [];

    if (options.flags.includes("g")) {
      let match: RegExpExecArray | null;
      while ((match = regex.exec(input)) !== null) {
        if (match[0] === "") {
          regex.lastIndex += 1;
        }
        matches.push({
          match: match[0],
          index: match.index,
          line: lineNumberAt(input, match.index),
          groups: match.slice(1),
          namedGroups: match.groups ?? {},
        });
      }
    } else {
      const match = regex.exec(input);
      if (match) {
        matches.push({
          match: match[0],
          index: match.index,
          line: lineNumberAt(input, match.index),
          groups: match.slice(1),
          namedGroups: match.groups ?? {},
        });
      }
    }

    let cursor = 0;
    const sorted = [...matches].sort((a, b) => a.index - b.index);
    for (const item of sorted) {
      if (item.index > cursor) {
        highlighted.push({ text: input.slice(cursor, item.index), match: false });
      }
      highlighted.push({
        text: input.slice(item.index, item.index + item.match.length),
        match: true,
      });
      cursor = item.index + item.match.length;
    }
    if (cursor < input.length) {
      highlighted.push({ text: input.slice(cursor), match: false });
    }

    const replaced = options.replaceMode
      ? input.replace(new RegExp(options.pattern, options.flags), options.replacement)
      : undefined;

    return { result: { matches, replaced, highlighted } };
  } catch (error) {
    return {
      error: {
        message: error instanceof Error ? error.message : "Invalid regular expression.",
      },
    };
  }
}

export function formatRegexOutput(result: RegexResult, replaceMode: boolean): string {
  const lines = result.matches.map((match, index) => {
    const groups =
      match.groups.length > 0 ? ` groups=[${match.groups.join(", ")}]` : "";
    const named =
      Object.keys(match.namedGroups).length > 0
        ? ` named=${JSON.stringify(match.namedGroups)}`
        : "";
    return `${index + 1}. line ${match.line} @${match.index}: "${match.match}"${groups}${named}`;
  });

  if (replaceMode && result.replaced !== undefined) {
    return ["Replace result:", result.replaced, "", "Matches:", ...lines].join("\n");
  }

  return ["Matches:", ...lines].join("\n");
}
