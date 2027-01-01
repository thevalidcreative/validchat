import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { addEvent, agentName, announce, conversationDto, deleteConversations, findConversation, listMessages, loadConversation, queueWebhooks } from "@/lib/chat";
import { toTeam, toVisitor } from "@/lib/realtime";

export const GET = agentRoute(async ({ companyId, params }) => {
  const conv = await findConversation(companyId, params.id);
  return { conversation: conversationDto(conv), ...(await listMessages(conv.id)) };
});

const schema = z.object({
  status: z.enum(["OPEN", "PENDING", "RESOLVED"]).optional(),
  assignee: z.string().nullable().optional(),
  tags: z.array(z.string()).max(20).optional(),
});
const VERB = { OPEN: "reopened this", PENDING: "marked this as waiting", RESOLVED: "closed this" };

export const PATCH = agentRoute(async ({ agent, companyId, req, params }) => {
  const conv = await findConversation(companyId, params.id);
  const input = await body(req, schema);
  const me = agentName(agent);

  if (input.status && input.status !== conv.status) {
    const resolved = input.status === "RESOLVED";
    await prisma.$transaction(async (db) => {
      await db.conversation.update({
        where: { id: conv.id },
        data: { status: input.status, resolvedAt: resolved ? new Date() : null, ...(resolved ? { agentReadSeq: conv.lastSeq } : {}) },
      });
      if (resolved) await queueWebhooks(db, companyId, "conversation.resolved", { conversationId: conv.id });
    });
    await addEvent(conv.id, agent.id, `${me} ${VERB[input.status]}`);
  }
  if (input.assignee !== undefined && input.assignee !== (conv.assignee?.uid ?? null)) {
    const to = input.assignee && (await prisma.agent.findFirst({ where: { uid: input.assignee, companyId, disabledAt: null } }));
    if (input.assignee && !to) throw new ApiError(400, "That person isn't on your team.", "bad_assignee");
    await prisma.conversation.update({ where: { id: conv.id }, data: { assigneeId: to ? to.id : null } });
    await addEvent(conv.id, agent.id, to ? (to.id === agent.id ? `${me} took this` : `${me} assigned this to ${agentName(to)}`) : `${me} unassigned this`);
  }
  if (input.tags) {
    const tags = await prisma.tag.findMany({ where: { companyId, uid: { in: input.tags } }, select: { id: true } });
    await prisma.conversation.update({ where: { id: conv.id }, data: { tags: { set: tags } } });
    await announce(conv.id, undefined, { teamOnly: true });
  }
  return { conversation: conversationDto(await loadConversation(conv.id)) };
});

export const DELETE = agentRoute(async ({ companyId, params }) => {
  const conv = await findConversation(companyId, params.id);
  await prisma.$transaction((db) => deleteConversations(db, { id: conv.id }));
  toTeam(companyId, "deleted", { ids: [conv.uid] });
  if (conv.visitorId) toVisitor(conv.visitorId, "reload", {});
}, "ADMIN");
