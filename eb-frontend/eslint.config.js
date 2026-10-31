import js from "@eslint/js";
import globals from "globals";
import eslintReact from "@eslint-react/eslint-plugin";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig } from "eslint/config";

export default defineConfig([
  { ignores: ["dist", "dev-dist"] },
  {
    files: ["**/*.{js,jsx}"],
    extends: [
      js.configs.recommended,
      eslintReact.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      // The official eslint-plugin-react-hooks owns the hooks rules; turn off
      // @eslint-react's reimplementations so problems aren't reported twice
      ...Object.fromEntries(
        [
          "error-boundaries",
          "exhaustive-deps",
          "purity",
          "rules-of-hooks",
          "set-state-in-effect",
          "set-state-in-render",
          "static-components",
          "unsupported-syntax",
          "use-memo",
        ].map((rule) => [`@eslint-react/${rule}`, "off"]),
      ),
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ["vite.config.js", "config/**/*.js"],
    languageOptions: { globals: globals.node },
  },
]);
