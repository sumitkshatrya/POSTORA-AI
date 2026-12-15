import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    fileParallelism: false,
    globalSetup: ["./src/test/globalSetup.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    include: ["src/**/*.test.ts"],
    env: {
      NODE_ENV: "test",
      USE_IN_MEMORY_DB: "true",
      USE_IN_MEMORY_QUEUE: "true",
      GEMINI_API_KEY: "",
      OPENAI_API_KEY: "",
      AI_ALLOW_STRUCTURED_FALLBACK: "true",
    },
  },
});
