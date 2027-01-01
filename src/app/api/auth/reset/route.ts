import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, assertSameOrigin, body, clientIp, limit, publicRoute } from "@/lib/http";
import { consumeLink, findLink, hashPassword, passwordField, startSession } from "@/lib/accounts";
import { dropAgent } from "@/lib/realtime";

export const POST = publicRoute(async (req) => {
  assertSameOrigin(req);
  await limit("reset", clientIp(req), 20, 3600);
  const input = await body(req, z.object({ token: z.string().max(200), password: passwordField }));
  const link = await findLink("reset", input.token);
  const agent = link.agentId && (await prisma.agent.findFirst({ where: { id: link.agentId, disabledAt: null } }));
  if (!agent) throw new ApiError(410, "This account is no longer active.", "link_expired");
  await consumeLink(link.id);
  await prisma.agent.update({ where: { id: agent.id }, data: { password: await hashPassword(input.password) } });
  await prisma.session.deleteMany({ where: { agentId: agent.id } });
  dropAgent(agent.id);
  return startSession(agent.id);
});
