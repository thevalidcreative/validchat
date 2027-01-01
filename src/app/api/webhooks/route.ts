import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { randomToken } from "@/lib/crypto";
import { webhookSchema } from "@/lib/schemas";
import { webhookUrlProblem } from "@/lib/webhooks";

export const GET = agentRoute(async ({ companyId }) => {
  const rows = await prisma.webhook.findMany({ where: { companyId }, orderBy: { id: "asc" } });
  return {
    webhooks: rows.map((w) => ({ id: w.uid, url: w.url, secret: w.secret, events: w.events, enabled: w.enabled, lastStatus: w.lastStatus, lastAt: w.lastAt?.toISOString() ?? null })),
  };
}, "ADMIN");

export const POST = agentRoute(async ({ companyId, req }) => {
  const input = await body(req, webhookSchema);
  const problem = webhookUrlProblem(input.url);
  if (problem) throw new ApiError(400, problem, "url");
  if ((await prisma.webhook.count({ where: { companyId } })) >= 10) throw new ApiError(400, "You can have up to 10 webhooks.", "too_many");
  const row = await prisma.webhook.create({ data: { uid: randomUUID(), companyId, secret: `whsec_${randomToken(24)}`, ...input } });
  return { id: row.uid };
}, "ADMIN");
