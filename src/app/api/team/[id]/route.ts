import type { Agent } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body, roleAtLeast } from "@/lib/http";
import { createLink } from "@/lib/accounts";
import { dropAgent } from "@/lib/realtime";

/** Finds a teammate the caller outranks. Nobody can change themselves or the owner here. */
async function target(agent: Agent, uid: string): Promise<Agent> {
  const member = await prisma.agent.findFirst({ where: { uid, companyId: agent.companyId, disabledAt: null } });
  if (!member) throw new ApiError(404, "That person isn't on your team.", "not_found");
  if (member.id === agent.id || roleAtLeast(member.role, agent.role)) throw new ApiError(403, "You can't change this person's access.", "forbidden");
  return member;
}

export const PATCH = agentRoute(async ({ agent, req, params }) => {
  const { role } = await body(req, z.object({ role: z.enum(["ADMIN", "AGENT"]) }));
  const member = await target(agent, params.id);
  if (agent.role !== "OWNER") throw new ApiError(403, "Only the owner can change roles.", "forbidden");
  await prisma.agent.update({ where: { id: member.id }, data: { role } });
}, "ADMIN");

/** Removes access at once. Their messages stay, and open chats go back to the shared inbox. */
export const DELETE = agentRoute(async ({ agent, params }) => {
  const member = await target(agent, params.id);
  await prisma.$transaction([
    // The address is freed so the person can be invited again later.
    prisma.agent.update({ where: { id: member.id }, data: { disabledAt: new Date(), email: `removed+${member.uid}@invalid`, name: member.name || member.email.split("@")[0], password: "!" } }),
    prisma.session.deleteMany({ where: { agentId: member.id } }),
    prisma.authToken.deleteMany({ where: { agentId: member.id } }),
    prisma.conversation.updateMany({ where: { assigneeId: member.id, status: { not: "RESOLVED" } }, data: { assigneeId: null } }),
  ]);
  dropAgent(member.id);
}, "ADMIN");

/** Creates a password-reset link to pass on, for servers without email. */
export const POST = agentRoute(async ({ agent, companyId, params }) => {
  const member = await target(agent, params.id);
  const { url } = await createLink({ kind: "reset", email: member.email, companyId, agentId: member.id, hours: 24 });
  return { url };
}, "ADMIN");
