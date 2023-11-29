import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react({
      jsxImportSource: "@emotion/react",
      babel: {
        plugins: ["@emotion/babel-plugin"],
      },
    }),
    "react-refresh",
  ],
  //TODO: doesn't seem to work
  rules: {
    "react-refresh/only-export-components": "warn",
  },
  server: { port: 3000, host: true },
});
