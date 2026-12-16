import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".next-native/**", ".next-web/**", "dist/**", "out/**", "build/**", "src-tauri/**", "next-env.d.ts"]),
]);
