import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  use: {
    browserName: "chromium",
    baseURL: "http://localhost:5173",
  },
});
