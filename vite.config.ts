import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const { version: appVersion } = JSON.parse(
  readFileSync(path.join(rootDir, "package.json"), "utf8"),
) as { version: string };

const plausibleDomain = process.env.VITE_PLAUSIBLE_DOMAIN?.trim();
const plausibleScriptUrl = process.env.VITE_PLAUSIBLE_SCRIPT_URL?.trim();

function plausibleHtmlPlugin(): Plugin {
  return {
    name: "plausible-opt-in",
    transformIndexHtml(html) {
      if (!plausibleDomain || !plausibleScriptUrl) return html;
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              defer: true,
              "data-domain": plausibleDomain,
              src: plausibleScriptUrl,
            },
            injectTo: "head",
          },
        ],
      };
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    plausibleHtmlPlugin(),
    VitePWA({
      // Disabled under Vitest; the service worker is a production concern.
      disable: Boolean(process.env.VITEST),
      // Prompt instead of auto-reload: a reload would discard in-progress tool state.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["apple-touch-icon.png", "logo.svg", "icons/*.png", "icons/*.ico"],
      manifest: {
        name: "DataEngUtils",
        short_name: "DataEngUtils",
        description:
          "Offline-first data engineering utilities that run entirely in your browser.",
        theme_color: "#0a84ff",
        background_color: "#1e1e1e",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Precache everything, including the ~11 MB wasm engine, so the app works
        // fully offline after the first visit.
        globPatterns: [
          "**/*.{js,css,html,png,svg,ico,wasm,webmanifest,parquet,avro,csv}",
        ],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        navigateFallback: "/index.html",
        cleanupOutdatedCaches: true,
        // Force-activate the v0.3.0 open-source SW so browsers with pre-PR#29
        // cached builds (which lacked PwaUpdater) don't stay stuck on the old
        // licensed UI. Can be removed in v0.3.1+ to restore prompt-only updates.
        skipWaiting: true,
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  build: {
    // No inline module-preload polyfill: it would violate `script-src 'self'`.
    modulePreload: { polyfill: false },
  },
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
