interface Window {
  /** Injected by the Plausible script; absent if analytics is blocked or offline. */
  plausible?: (event: string) => void;
}
