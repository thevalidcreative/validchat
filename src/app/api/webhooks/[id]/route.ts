import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body, limit } from "@/lib/http";
import { webhookSchema } from "@/lib/schemas";
import { deliver, webhookUrlProblem } from "@/lib/webhooks";

export const PATCH = agentRoute(async ({ companyId, req, params }) => {
  const data = await body(req, webhookSchema);
  const problem = webhookUrlProblem(data.url);
  if (problem) throw new ApiError(400, problem, "url");
  const { count } = await prisma.webhook.updateMany({ where: { uid: params.id, companyId }, data });
  if (!count) throw new ApiError(404, "That webhook was deleted.", "not_found");
}, "ADMIN");

export const DELETE = agentRoute(async ({ companyId, params }) => {
  await prisma.webhook.deleteMany({ where: { uid: params.id, companyId } });
}, "ADMIN");

/** Sends a signed "ping" and reports what came back. */
export const POST = agentRoute(async ({ companyId, params }) => {
  await limit("webhook-test", String(companyId), 20, 600);
  const hook = await prisma.webhook.findFirst({ where: { uid: params.id, companyId } });
  if (!hook) throw new ApiError(404, "That webhook was deleted.", "not_found");
  const lastStatus = await deliver(hook, randomUUID(), "ping", { message: "Test from ValidChat" }).then(String, (e: Error) => e.message.slice(0, 200));
  await prisma.webhook.update({ where: { id: hook.id }, data: { lastStatus, lastAt: new Date() } });
  return { status: lastStatus, ok: /^2\d\d$/.test(lastStatus) };
}, "ADMIN");
