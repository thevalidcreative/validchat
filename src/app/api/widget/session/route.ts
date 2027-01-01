import { z } from "zod";
import { body, clientIp, limit } from "@/lib/http";
import { siteRoute } from "@/lib/widget-site";
import { openVisitorSession, TOKEN_SECONDS } from "@/lib/visitor-auth";

const schema = z.object({ resume: z.string().max(100).nullish(), locale: z.string().max(20).optional() });

/** Gives this browser a one-hour token, tied to one visitor on one site. */
export const POST = siteRoute(async ({ company, site, req }) => {
  await limit("widget-session", clientIp(req), 60, 600);
  const input = await body(req, schema);
  const { token, resume } = await openVisitorSession(company, site, input.resume ?? undefined, input.locale);
  return { token, resume, expiresIn: TOKEN_SECONDS };
});
