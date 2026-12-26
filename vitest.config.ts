import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  maxWorkers: 1,
  resolve: {
    alias: {
      "@": path.resolve("./"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 120000,
    maxWorkers: 1,
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
  },
});
