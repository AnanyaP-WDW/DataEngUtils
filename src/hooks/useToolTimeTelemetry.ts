import { useCallback, useEffect, useRef } from "react";
import { durationBucket, track, trackBeacon } from "../lib/telemetry";

const MIN_SEGMENT_MS = 1_000;

/**
 * Sends one `Tool Time` event per visible segment: on tool switch/unmount and
 * when the tab is hidden. Hidden time is excluded; tab switches split segments.
 */
export function useToolTimeTelemetry(toolId: string | null): void {
  const toolRef = useRef<string | null>(null);
  const sinceRef = useRef<number | null>(null);

  const flush = useCallback((beacon: boolean) => {
    const tool = toolRef.current;
    const since = sinceRef.current;
    sinceRef.current = null;
    if (!tool || since === null) return;

    const elapsed = performance.now() - since;
    if (elapsed < MIN_SEGMENT_MS) return;

    const props = { tool, duration: durationBucket(elapsed) };
    if (beacon) trackBeacon("Tool Time", props);
    else track("Tool Time", props);
  }, []);

  useEffect(() => {
    if (toolId) {
      toolRef.current = toolId;
      sinceRef.current =
        document.visibilityState === "visible" ? performance.now() : null;
    }

    return () => {
      flush(false);
      toolRef.current = null;
      sinceRef.current = null;
    };
  }, [flush, toolId]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flush(true);
      } else if (toolRef.current && sinceRef.current === null) {
        sinceRef.current = performance.now();
      }
    };
    const onPageHide = () => flush(true);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [flush]);
}
