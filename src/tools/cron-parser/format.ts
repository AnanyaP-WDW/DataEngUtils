import cronstrue from "cronstrue";
import { parseExpression } from "cron-parser";
import type { ToolErrorInfo } from "../../lib/tool-types";
import { NEXT_RUN_COUNT, type CronFlavor } from "./config";

export interface CronParseResult {
  description: string;
  nextRunsLocal: string[];
  nextRunsUtc: string[];
  heatmap: boolean[][];
}

function normalizeExpression(input: string, flavor: CronFlavor): string {
  const trimmed = input.trim();
  if (flavor === "airflow" && trimmed.split(/\s+/).length === 6) {
    return trimmed.split(/\s+/).slice(1).join(" ");
  }
  return trimmed;
}

export function parseCronExpression(
  input: string,
  flavor: CronFlavor,
): { result?: CronParseResult; error?: ToolErrorInfo } {
  if (!input.trim()) {
    return { result: undefined };
  }

  try {
    const expression = normalizeExpression(input, flavor);
    const description = cronstrue.toString(expression, { throwExceptionOnParseError: true });

    const parser = parseExpression(expression, {
      currentDate: new Date(),
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    const nextRunsLocal: string[] = [];
    const nextRunsUtc: string[] = [];
    const heatmap = Array.from({ length: 7 }, () => Array(24).fill(false));
    const end = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    for (let i = 0; i < NEXT_RUN_COUNT; i += 1) {
      const next = parser.next().toDate();
      nextRunsLocal.push(next.toLocaleString());
      nextRunsUtc.push(next.toISOString());
    }

    const heatmapParser = parseExpression(expression, {
      currentDate: new Date(),
    });

    let guard = 0;
    while (guard < 500) {
      const next = heatmapParser.next().toDate();
      if (next > end) break;
      heatmap[next.getDay()][next.getHours()] = true;
      guard += 1;
    }

    return {
      result: {
        description,
        nextRunsLocal,
        nextRunsUtc,
        heatmap,
      },
    };
  } catch (error) {
    return {
      error: {
        message:
          error instanceof Error ? error.message : "Unable to parse cron expression.",
      },
    };
  }
}

export function formatCronOutput(result: CronParseResult): string {
  const lines = [
    `Description: ${result.description}`,
    "",
    "Next 10 runs (local):",
    ...result.nextRunsLocal.map((run, index) => `${index + 1}. ${run}`),
    "",
    "Next 10 runs (UTC):",
    ...result.nextRunsUtc.map((run, index) => `${index + 1}. ${run}`),
  ];
  return lines.join("\n");
}
