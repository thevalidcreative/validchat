import type { Company } from "@prisma/client";
import { prisma } from "./prisma";
import { ApiError, errorResponse } from "./http";
import { hostAllowed, originHost } from "./domains";

/**
 * Routes called by widget.js from the customer's own page. The Origin header
 * is set by the browser and can't be changed by scripts, so it decides which
 * site is asking. Errors carry CORS headers too, so the loader can explain
 * them in the console.
 */
export function siteRoute(handler: (ctx: { company: Company; site: string; req: Request }) => Promise<object>) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    let res: Response;
    try {
      const key = new URL(req.url).searchParams.get("key") ?? "";
      const company = await prisma.company.findUnique({ where: { apiKey: key } });
      if (!company) throw new ApiError(404, "Unknown site key. Copy the snippet from ValidChat again.", "unknown_key");
      const site = originHost(origin);
      if (!site || !hostAllowed(site, company.allowedDomains)) {
        throw new ApiError(403, `${site ?? "This page"} is not on this key's list of allowed domains.`, "domain_not_allowed");
      }
      res = Response.json(await handler({ company, site, req }));
    } catch (error) {
      res = errorResponse(error);
    }
    if (origin) res.headers.set("access-control-allow-origin", origin);
    res.headers.set("vary", "origin");
    res.headers.set("cache-control", "no-store");
    return res;
  };
}
