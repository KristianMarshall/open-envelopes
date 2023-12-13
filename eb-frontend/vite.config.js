import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { manifestConfig } from "./config/manifestConfig";

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    react({
      jsxImportSource: "@emotion/react",
      babel: {
        plugins: ["@emotion/babel-plugin"],
      },
    }),
    VitePWA({
      registerType: "prompt",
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
  //TODO: get eslint error/warnings to print somewhere
  rules: {
    "react-refresh/only-export-components": "warn",
  },
  server: { port: 3000, host: true },
  build: {
    sourcemap: true, //TODO: remove this for prod
  },
}));
