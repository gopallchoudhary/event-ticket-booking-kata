import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import turbo from "eslint-plugin-turbo";
import tseslint from "typescript-eslint";

export const config = defineConfig([
  globalIgnores([
    "**/generated/**",
    "**/dist/**",
    "**/coverage/**",
    "**/.turbo/**",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: { turbo },
    rules: { "turbo/no-undeclared-env-vars": "warn" },
  },
  prettier,
]);
