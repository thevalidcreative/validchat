import { prisma } from "@/lib/prisma";
import { frameAncestors } from "@/lib/domains";
import { baseUrl } from "@/lib/env";

const HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Chat</title>
<link rel="stylesheet" href="/widget/frame.css">
</head>
<body><div id="app"></div><script src="/widget/frame.js" defer></script></body>
</html>`;

/**
 * The chat window. frame-ancestors makes the browser refuse to show it on any
 * site that isn't on the company's list, whatever the embedding page does.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  let ancestors = "'self'"; // The dashboard's live preview.
  if (!q.has("preview")) {
    const company = await prisma.company.findUnique({ where: { apiKey: q.get("key") ?? "" }, select: { allowedDomains: true } });
    ancestors = frameAncestors(company?.allowedDomains ?? []);
  }
  const ws = baseUrl().replace(/^http/, "ws");
  return new Response(HTML, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self' ${ws}; base-uri 'none'; form-action 'none'; frame-ancestors ${ancestors}`,
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "cache-control": "no-cache",
    },
  });
}
