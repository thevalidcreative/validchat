import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const db = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/validchat_test";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "tests/global-setup.ts",
    fileParallelism: false, // The tests share one database.
    env: {
      DATABASE_URL: db,
      DIRECT_URL: db,
      APP_SECRET: "test-secret-test-secret-test-secret-1234",
      PUBLIC_BASE_URL: "http://localhost:3000",
      ALLOW_PRIVATE_WEBHOOKS: "true",
      SMTP_URL: "",
      ANTHROPIC_API_KEY: "",
    },
  },
});
