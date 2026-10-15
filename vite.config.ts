import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Force jose's browser build (Web Crypto, not Node crypto).
      jose: path.resolve(rootDir, "node_modules/jose/dist/browser/index.js"),
      // Compiled WASM engine (wasm-pack output). Aliased so the worker can import
      // it while TypeScript uses the ambient declaration in src/vite-env.d.ts.
      "@engine": path.resolve(rootDir, "wasm/pkg/dataengutils_engine.js"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
