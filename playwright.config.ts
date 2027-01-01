import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const db = (process.env.TEST_DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/validchat_test");
if (!/test/.test(new URL(db).pathname)) throw new Error("TEST_DATABASE_URL must name a database with 'test' in it.");
const env = {
  DATABASE_URL: db,
  DIRECT_URL: db,
  APP_SECRET: "e2e-secret-e2e-secret-e2e-secret-123456",
  PORT: "3100",
  PUBLIC_BASE_URL: "http://localhost:3100",
  ALLOW_PRIVATE_WEBHOOKS: "true",
  SMTP_URL: "",
  MAIL_FROM: "",
  ANTHROPIC_API_KEY: "",
};
Object.assign(process.env, env); // The tests create accounts through the same database.

// Some machines come with a browser already installed here.
const installed = "/opt/pw-browsers/chromium";

/** Runs against the production build: `npm run build` first. */
export default defineConfig({
  testDir: "e2e",
  timeout: 40_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: 3,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: env.PUBLIC_BASE_URL, locale: "en-GB", trace: "retain-on-failure", launchOptions: existsSync(installed) ? { executablePath: installed } : {} },
  webServer: {
    command: "npx prisma migrate deploy && node dist/server.js",
    url: `${env.PUBLIC_BASE_URL}/api/health`,
    env,
    timeout: 60_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
