export const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
] as const;

export type AppTimezone = (typeof TIMEZONES)[number];

export const DEFAULT_TIMEZONE: AppTimezone = "America/New_York";

export const SAMPLE_TIMESTAMP = "1705314600";
