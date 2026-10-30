import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "./telemetry";

const stubWindow = () => {
  const plausible = vi.fn();
  vi.stubGlobal("window", { plausible });
  return plausible;
};

describe("track", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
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

    expect(() => track("Licence Activated")).not.toThrow();
  });
});
