export const CRON_FLAVORS = [
  { value: "unix", label: "Unix" },
  { value: "quartz", label: "Quartz" },
  { value: "airflow", label: "Airflow" },
] as const;

export type CronFlavor = (typeof CRON_FLAVORS)[number]["value"];

export const DEFAULT_CRON = "0 9 * * 1-5";
export const DEFAULT_FLAVOR: CronFlavor = "unix";
export const NEXT_RUN_COUNT = 10;

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
