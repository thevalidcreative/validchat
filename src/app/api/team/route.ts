import { prisma } from "@/lib/prisma";
import { agentRoute, roleAtLeast } from "@/lib/http";
import { agentName } from "@/lib/chat";
import { seenRecently } from "@/lib/presence";

export const GET = agentRoute(async ({ agent, companyId }) => {
  const [members, invites] = await Promise.all([
    prisma.agent.findMany({ where: { companyId, disabledAt: null }, orderBy: { id: "asc" } }),
    roleAtLeast(agent.role, "ADMIN")
      ? prisma.authToken.findMany({ where: { companyId, kind: "invite", usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { id: "asc" } })
      : [],
  ]);
  return {
    members: members.map((m) => ({ id: m.uid, name: agentName(m), email: m.email, role: m.role, online: seenRecently(m.lastSeenAt) && !m.away })),
    invites: invites.map((i) => ({ id: i.uid, email: i.email, role: i.role, expiresAt: i.expiresAt.toISOString() })),
  };
});
