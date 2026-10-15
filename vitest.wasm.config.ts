import { defineConfig } from "vitest/config";

/**
 * Integration tests for the compiled WASM engine. Separate from the default
 * `npm run test` so the JS gate does not require a Rust toolchain; run with
 * `npm run test:wasm` after `npm run wasm:build`.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests-wasm/**/*.test.ts"],
  },
});
