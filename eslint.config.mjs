import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // La app de Next vive en apps/web
  { settings: { next: { rootDir: "apps/web" } } },
  globalIgnores([
    "**/.next/**",
    "**/.next-web/**",
    "**/dist/**",
    "**/out/**",
    "**/build/**",
    "**/.svelte-kit/**",
    "apps/desktop/src-tauri/**",
    "**/next-env.d.ts",
  ]),
]);
