import { afterEach, describe, expect, it, vi } from "vitest";
import {
  durationBucket,
  isAnalyticsEnabled,
  track,
  trackBeacon,
} from "./telemetry";

const stubWindow = () => {
  const plausible = vi.fn();
  vi.stubGlobal("window", { plausible });
  return plausible;
};

const stubBeacon = () => {
  const plausible = vi.fn();
  const sendBeacon = vi.fn((_url: string, _body: Blob) => true);
  vi.stubEnv("VITE_PLAUSIBLE_DOMAIN", "app.dataengutils.com");
  vi.stubEnv(
    "VITE_PLAUSIBLE_SCRIPT_URL",
    "https://plausible.ananyapathak.xyz/js/script.js",
  );
  vi.stubEnv(
    "VITE_PLAUSIBLE_API_URL",
    "https://plausible.ananyapathak.xyz/api/event",
  );
  vi.stubGlobal("window", {
    plausible,
    location: {
      href: "https://app.dataengutils.com/",
      hostname: "app.dataengutils.com",
    },
  });
  vi.stubGlobal("navigator", { doNotTrack: null, sendBeacon });
  return { plausible, sendBeacon };
};

describe("track", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reports analytics disabled by default when env vars are unset", () => {
    expect(isAnalyticsEnabled()).toBe(false);
  });

  it("reports analytics enabled when both domain and script url are set", () => {
    vi.stubEnv("VITE_PLAUSIBLE_DOMAIN", "app.dataengutils.com");
    vi.stubEnv(
      "VITE_PLAUSIBLE_SCRIPT_URL",
      "https://plausible.ananyapathak.xyz/js/script.js",
    );
    expect(isAnalyticsEnabled()).toBe(true);
  });

  it("sends the event and allowlisted props", () => {
    const plausible = stubWindow();
    vi.stubGlobal("navigator", { doNotTrack: null });

    track("Engine Run", { op: "queryParquet", ms: 42 });

    expect(plausible).toHaveBeenCalledTimes(1);
    const [event, options] = plausible.mock.calls[0];
    expect(event).toBe("Engine Run");
    expect(options.props).toMatchObject({ op: "queryParquet", ms: 42 });
  });

  it("drops events when Do Not Track is on", () => {
    const plausible = stubWindow();
    vi.stubGlobal("navigator", { doNotTrack: "1" });

    track("File Exported");

    expect(plausible).not.toHaveBeenCalled();
  });

  it("drops events when Global Privacy Control is on", () => {
    const plausible = stubWindow();
    vi.stubGlobal("navigator", { doNotTrack: null, globalPrivacyControl: true });

    track("Tool Opened", { tool: "parquet-query" });

    expect(plausible).not.toHaveBeenCalled();
  });

  it("does nothing when the analytics script is absent", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { doNotTrack: null });

    expect(() => track("Tool Opened", { tool: "sql-formatter" })).not.toThrow();
  });

  it("buckets visible time", () => {
    expect(durationBucket(0)).toBe("0-10s");
    expect(durationBucket(9_999)).toBe("0-10s");
    expect(durationBucket(10_000)).toBe("10-30s");
    expect(durationBucket(29_999)).toBe("10-30s");
    expect(durationBucket(30_000)).toBe("30-60s");
    expect(durationBucket(59_999)).toBe("30-60s");
    expect(durationBucket(60_000)).toBe("1-5m");
    expect(durationBucket(299_999)).toBe("1-5m");
    expect(durationBucket(300_000)).toBe("5m+");
  });

  it("does not beacon when analytics env vars are unset", () => {
    const plausible = vi.fn();
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("window", {
      plausible,
      location: {
        href: "https://app.dataengutils.com/",
        hostname: "app.dataengutils.com",
      },
    });
    vi.stubGlobal("navigator", { doNotTrack: null, sendBeacon });

    trackBeacon("Tool Time", { tool: "sql-formatter", duration: "10-30s" });

    expect(sendBeacon).not.toHaveBeenCalled();
    expect(plausible).not.toHaveBeenCalled();
  });

  it("sends Tool Time through the beacon endpoint", async () => {
    const { plausible, sendBeacon } = stubBeacon();

    trackBeacon("Tool Time", { tool: "sql-formatter", duration: "10-30s" });

    expect(plausible).not.toHaveBeenCalled();
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, body] = sendBeacon.mock.calls[0];
    expect(url).toBe("https://plausible.ananyapathak.xyz/api/event");
    expect(JSON.parse(await body.text())).toMatchObject({
      n: "Tool Time",
      u: "https://app.dataengutils.com/",
      d: "app.dataengutils.com",
      p: { tool: "sql-formatter", duration: "10-30s" },
      h: 1,
    });
  });

  it("does not beacon when Do Not Track is on", () => {
    const { sendBeacon } = stubBeacon();
    vi.stubGlobal("navigator", { doNotTrack: "1", sendBeacon });

    trackBeacon("Tool Time", { tool: "sql-formatter", duration: "10-30s" });

    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("falls back to the script when sendBeacon is unavailable", () => {
    const { plausible } = stubBeacon();
    vi.stubGlobal("navigator", { doNotTrack: null, sendBeacon: () => false });

    trackBeacon("Tool Time", { tool: "sql-formatter", duration: "10-30s" });

    expect(plausible).toHaveBeenCalledWith("Tool Time", {
      props: { tool: "sql-formatter", duration: "10-30s" },
    });
  });
});
