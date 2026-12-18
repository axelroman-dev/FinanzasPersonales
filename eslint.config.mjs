import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import ts from "typescript-eslint";

export default defineConfig([
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: {
      parserOptions: { parser: ts.parser, extraFileExtensions: [".svelte"] },
    },
  },
  {
    rules: {
      // Variables que se ignoran a propósito: con _ al inicio
      // La app no usa paths.base: los enlaces y goto() van tal cual
      "svelte/no-navigation-without-resolve": "off",
      // {" "} marca un espacio a propósito, como en el JSX que se portó
      "svelte/no-useless-mustaches": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  globalIgnores([
    "**/dist/**",
    "**/build/**",
    "**/.svelte-kit/**",
    "**/test-results/**",
    "**/playwright-report/**",
    "apps/desktop/src-tauri/**",
  ]),
]);
