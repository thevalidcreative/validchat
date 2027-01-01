import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  // The chat window uses Preact, which React's compiler rules don't describe.
  { files: ["src/widget/**"], rules: { "react-hooks/refs": "off", "react-hooks/immutability": "off", "react-hooks/set-state-in-effect": "off", "@next/next/no-img-element": "off", "react/no-unknown-property": ["error", { ignore: ["class", "stroke-width", "stroke-linecap", "stroke-linejoin"] }] } },
  globalIgnores([".next/**", "dist/**", "public/widget.js", "public/widget/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
