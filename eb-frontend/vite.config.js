import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { manifestConfig } from "./config/manifestConfig";

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd());

  return {
    plugins: [
      react(),
      VitePWA({
        // A new version waits until the app says so (src/serviceWorker.js:
        // a snackbar offers the reload), and the app registers the worker
        // itself rather than through an injected script
        registerType: "prompt",
        injectRegister: false,
        devOptions: {
          enabled: command === "serve",
        },
        includeAssets: [
          "favicon.ico",
          "apple-touch-icon.png",
          // The top bar's logo on the light and on the dark scheme
          "logo-day-192x192.png",
          "logo-dusk-192x192.png",
          "safari-pinned-tab.svg",
        ],
        manifest: manifestConfig,
        workbox: {
          // The service worker answers other navigations with the app's
          // index.html; these are the backend's (an assistant image opened in
          // a tab, the OAuth sign-in pages), so they go to the network
          navigateFallbackDenylist: [/^\/api\//, /^\/mcp/, /^\/oauth\//, /^\/\.well-known\//],
        },
      }),
    ],
    // virtual:pwa-register (src/serviceWorker.js) imports workbox-window
    // lazily, which the dev server would otherwise find only on first use
    // and re-bundle, failing that page's request for it
    optimizeDeps: {
      include: ["workbox-window"],
    },
    resolve: {
      alias: {
        // The app imports MUI X through "#mui-x/..." (src/MuiX/)
        "#mui-x": fileURLToPath(new URL("./src/MuiX", import.meta.url)),
      },
    },
    server: {
      port: 3000,
      host: true,
      allowedHosts: [
        "localhost",
        "devbudget.ourhippocampus.ca",
        "budget.ourhippocampus.ca",
      ],
      open: env?.VITE_APP_OPEN_BROWSER === "true",
      // The backend serves the API and, when MCP_ENABLED, the MCP server and
      // its OAuth endpoints, all under the app's own origin (PUBLIC_URL)
      proxy: Object.fromEntries(
        ["/api", "/mcp", "/oauth", "/.well-known/oauth-"].map((path) => [
          path,
          {
            target: process.env.BACKEND_PROXY_TARGET || "http://localhost:3003",
            // The backend builds the OAuth URLs from the Host it was called
            // with, which must stay the app's (the string form rewrites it)
            changeOrigin: false,
          },
        ])
      ),
    },
    // Unit tests (yarn test): Vitest, for logic that needs no browser. Tests
    // sit beside their module as *.test.js
    test: {
      include: ["src/**/*.test.{js,jsx}"],
      environment: "node",
      // The user's zone, whatever the machine's (a cloud container runs in UTC)
      env: { TZ: "America/Toronto" },
    },
    build: {
      sourcemap: command === "serve", //TODO not working for mui in prod?
      chunkSizeWarningLimit: 1000,
    },
  };
});
