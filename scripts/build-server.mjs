import { build } from "esbuild";

// Bundles our own code only; packages stay in node_modules.
await build({
  entryPoints: { server: "server.ts", "reset-password": "scripts/reset-password.ts" },
  outdir: "dist",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  define: { "process.env.NODE_ENV": '"production"' },
});
// Next.js reads NODE_ENV itself at startup.
const { readFile, writeFile } = await import("node:fs/promises");
for (const file of ["dist/server.js", "dist/reset-password.js"]) await writeFile(file, `import "./env.js";\n${await readFile(file, "utf8")}`);
await writeFile("dist/env.js", 'import { existsSync } from "node:fs";\nprocess.env.NODE_ENV = "production";\nif (existsSync(".env")) process.loadEnvFile(".env");\n');
