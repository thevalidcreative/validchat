import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, assertSameOrigin, body, clientIp, limit, publicRoute } from "@/lib/http";
import { consumeLink, findLink, hashPassword, nameField, passwordField, startSession } from "@/lib/accounts";

/** Shows who the invite is for, before it is accepted. */
export const GET = publicRoute(async (req) => {
  await limit("invite", clientIp(req), 60, 3600);
  const link = await findLink("invite", new URL(req.url).searchParams.get("token") ?? "");
  return { company: link.company.name, email: link.email, role: link.role };
});

export const POST = publicRoute(async (req) => {
  assertSameOrigin(req);
  await limit("invite", clientIp(req), 60, 3600);
  const input = await body(req, z.object({ token: z.string().max(200), name: nameField, password: passwordField }));
  const link = await findLink("invite", input.token);
  const existing = await prisma.agent.findUnique({ where: { email: link.email } });
  if (existing) throw new ApiError(409, "An account with this email already exists.", "email_taken");
  await consumeLink(link.id);
  const agent = await prisma.agent.create({
    data: { uid: randomUUID(), name: input.name, email: link.email, password: await hashPassword(input.password), role: link.role ?? "AGENT", companyId: link.companyId },
  });
  return startSession(agent.id);
});
