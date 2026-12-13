import { globSync } from "node:fs";
import { defineConfig } from "vitest/config";

const unitPatterns = [
  "apps/*/tests/unit/**/*.test.ts",
  "packages/*/tests/unit/**/*.test.ts",
];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: unitPatterns,
        },
      },
      {
        test: {
          name: "integration",
          environment: "node",
          include: ["{apps,packages}/*/tests/integration/**/*.test.ts"],
          fileParallelism: false,
        },
      },
      {
        test: {
          name: "component",
          environment: "jsdom",
          include: ["apps/web/tests/component/**/*.test.{ts,tsx}"],
          setupFiles: ["./apps/web/tests/setup.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["{apps/api,packages/*}/src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.d.ts"],
      reportsDirectory: "coverage/unit",
      // Vitest otherwise publishes a zero-coverage report even when discovery fails.
      reporter: globSync(unitPatterns).length
        ? ["text", "json-summary", "html"]
        : [],
    },
  },
});
