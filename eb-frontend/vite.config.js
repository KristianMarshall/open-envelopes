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
        registerType: "autoUpdate",
        devOptions: {
          enabled: command === "serve",
        },
        includeAssets: [
          "favicon.ico",
          "apple-touch-icon.png",
          "safari-pinned-tab.svg",
        ],
        manifest: manifestConfig,
      }),
    ],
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
      proxy: {
        "/api": process.env.BACKEND_PROXY_TARGET || "http://localhost:3003",
      },
    },
    // Unit tests (yarn test): Vitest, for logic that needs no browser. Tests
    // sit beside their module as *.test.js
    test: {
      include: ["src/**/*.test.{js,jsx}"],
      environment: "node",
    },
    build: {
      sourcemap: command === "serve", //TODO not working for mui in prod?
      chunkSizeWarningLimit: 1000,
    },
  };
});
