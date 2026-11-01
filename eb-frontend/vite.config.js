import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { manifestConfig } from "./config/manifestConfig";

const MUI_X_PLANS = ["premium", "community"];

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd());

  // VITE_MUI_X_PLAN picks the MUI X packages the app uses; unset or empty
  // (as docker-compose passes it) means premium. The app imports them through
  // "#mui-x/...", which resolves to src/MuiX/<plan>/, so the other plan's
  // packages never enter the build.
  const muiXPlan = env.VITE_MUI_X_PLAN || "premium";
  if (!MUI_X_PLANS.includes(muiXPlan)) {
    throw new Error(
      `VITE_MUI_X_PLAN must be one of ${MUI_X_PLANS.join(", ")}, not "${muiXPlan}"`,
    );
  }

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
        "#mui-x": fileURLToPath(
          new URL(`./src/MuiX/${muiXPlan}`, import.meta.url),
        ),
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
    build: {
      sourcemap: command === "serve", //TODO not working for mui in prod?
      chunkSizeWarningLimit: 1000,
    },
  };
});
