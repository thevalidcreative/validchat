import { build } from "esbuild";

// Bundles our own code only; packages stay in node_modules.
await build({
  entryPoints: ["server.ts"],
  outfile: "dist/server.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  packages: "external",
  define: { "process.env.NODE_ENV": '"production"' },
});
// Next.js reads NODE_ENV itself at startup.
const { readFile, writeFile } = await import("node:fs/promises");
await writeFile("dist/server.js", `import "./env.js";\n${await readFile("dist/server.js", "utf8")}`);
await writeFile("dist/env.js", 'import { existsSync } from "node:fs";\nprocess.env.NODE_ENV = "production";\nif (existsSync(".env")) process.loadEnvFile(".env");\n');
