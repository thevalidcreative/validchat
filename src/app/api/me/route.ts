import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body, limit, readCookie, SESSION_COOKIE } from "@/lib/http";
import { checkPassword, emailField, hashPassword, nameField, passwordField } from "@/lib/accounts";
import { aiConfigured, emailConfigured } from "@/lib/env";
import { sha256 } from "@/lib/crypto";
import { availability } from "@/lib/presence";
import { toCompanyVisitors } from "@/lib/realtime";
import type { Me } from "@/lib/types";

export const GET = agentRoute(async ({ agent, company }): Promise<Me> => {
  // Keeps presence working for dashboards that can only poll.
  await prisma.agent.update({ where: { id: agent.id }, data: { lastSeenAt: new Date() } });
  return {
    id: agent.uid,
    name: agent.name,
    email: agent.email,
    role: agent.role,
    away: agent.away,
    emailNotify: agent.emailNotify,
    company: { name: company.name, key: company.apiKey, installed: Boolean(company.widgetSeenAt) },
    features: { email: emailConfigured(), ai: aiConfigured() && company.aiEnabled },
  };
});

const schema = z.object({
  name: nameField.optional(),
  email: emailField.optional(),
  away: z.boolean().optional(),
  emailNotify: z.boolean().optional(),
  currentPassword: z.string().max(200).optional(),
  newPassword: passwordField.optional(),
});

export const PATCH = agentRoute(async ({ agent, company, req }) => {
  const { currentPassword, newPassword, ...data } = await body(req, schema);
  const emailChanged = data.email !== undefined && data.email !== agent.email;
  if (newPassword || emailChanged) {
    await limit("password", String(agent.id), 10, 900);
    if (!(await checkPassword(currentPassword ?? "", agent))) throw new ApiError(400, "Your current password isn't right.", "bad_password");
  }
  if (emailChanged && (await prisma.agent.findUnique({ where: { email: data.email } }))) {
    throw new ApiError(409, "Another account uses that email.", "email_taken");
  }
  await prisma.agent.update({ where: { id: agent.id }, data: { ...data, ...(newPassword ? { password: await hashPassword(newPassword) } : {}) } });
  if (newPassword) {
    const current = sha256(readCookie(req.headers.get("cookie"), SESSION_COOKIE) ?? "");
    await prisma.session.deleteMany({ where: { agentId: agent.id, tokenHash: { not: current } } });
  }
  if (data.away !== undefined) toCompanyVisitors(company.id, "availability", await availability(company));
});
