import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";

const common = { bundle: true, minify: true, target: ["es2022", "chrome105", "safari16.4", "firefox110"], logLevel: "warning", legalComments: "none" };
await Promise.all([
  build({ ...common, entryPoints: ["src/widget/loader.ts"], outfile: "public/widget.js", format: "iife" }),
  build({
    ...common,
    entryPoints: { frame: "src/widget/frame/main.tsx" },
    outdir: "public/widget",
    format: "iife",
    jsx: "automatic",
    jsxImportSource: "preact",
    define: { "process.env.NODE_ENV": '"production"' },
  }),
]);

// What a visitor downloads. The budgets keep the "loads quickly" promise honest.
const budgets = { "public/widget.js": 5, "public/widget/frame.js": 40, "public/widget/frame.css": 5 };
for (const [file, max] of Object.entries(budgets)) {
  const kb = gzipSync(await readFile(file)).length / 1024;
  console.log(`${file}  ${kb.toFixed(1)} KB gzipped`);
  if (kb > max) throw new Error(`${file} is over its ${max} KB budget`);
}
