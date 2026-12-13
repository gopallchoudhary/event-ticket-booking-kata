import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: true,
  use: {
    browserName: "chromium",
    baseURL: "http://localhost:5173",
  },
});
