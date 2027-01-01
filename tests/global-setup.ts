import { execFileSync } from "node:child_process";

/** Applies the real migrations. The database name must look like a test one, so nobody points this at live data. */
export default function setup({ config }: { config: { env: Record<string, string> } }) {
  const url = config.env.DATABASE_URL;
  if (!/test/.test(new URL(url).pathname)) throw new Error("TEST_DATABASE_URL must name a database with 'test' in it.");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url }, stdio: "pipe" });
}
