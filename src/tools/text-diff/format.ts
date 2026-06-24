import { diffLines } from "diff";
import type { ToolErrorInfo } from "../../lib/tool-types";
import type { DiffView } from "./config";

export function buildTextDiff(
  left: string,
  right: string,
  view: DiffView,
): { output?: string; error?: ToolErrorInfo } {
  const changes = diffLines(left, right);

  if (view === "inline") {
    const lines = changes.flatMap((part) => {
      const prefix = part.added ? "+ " : part.removed ? "- " : "  ";
      return part.value
        .split("\n")
        .filter((line, index, array) => line.length > 0 || index < array.length - 1)
        .map((line) => `${prefix}${line}`);
    });
    return { output: lines.join("\n") };
  }

  const leftLines: string[] = [];
  const rightLines: string[] = [];

  for (const part of changes) {
    const split = part.value.split("\n");
    if (split[split.length - 1] === "") split.pop();
    if (part.removed) {
      leftLines.push(...split.map((line) => `- ${line}`));
      rightLines.push(...split.map(() => ""));
    } else if (part.added) {
      leftLines.push(...split.map(() => ""));
      rightLines.push(...split.map((line) => `+ ${line}`));
    } else {
      leftLines.push(...split.map((line) => `  ${line}`));
      rightLines.push(...split.map((line) => `  ${line}`));
    }
  }

  const width = Math.max(
    ...leftLines.map((line) => line.length),
    ...rightLines.map((line) => line.length),
    1,
  );

  const output = leftLines
    .map((line, index) => `${line.padEnd(width)} │ ${rightLines[index] ?? ""}`)
    .join("\n");

  return { output };
}
