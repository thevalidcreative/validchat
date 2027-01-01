import type { Prisma } from "@prisma/client";
import { likeText, prisma } from "@/lib/prisma";
import { agentRoute } from "@/lib/http";
import { conversationDto, conversationInclude } from "@/lib/chat";

const PAGE = 40;

export const GET = agentRoute(async ({ agent, companyId, req }) => {
  const q = new URL(req.url).searchParams;
  const status = q.get("status");
  const assignee = q.get("assignee");
  const search = q.get("q")?.trim().slice(0, 100);
  const before = q.get("before");
  const beforeDate = before ? new Date(before) : null;
  const has = { contains: likeText(search ?? ""), mode: "insensitive" as const };
  const where: Prisma.ConversationWhereInput = {
    companyId,
    ...(status === "OPEN" || status === "PENDING" || status === "RESOLVED" ? { status } : {}),
    ...(assignee === "me" ? { assigneeId: agent.id } : assignee === "none" ? { assigneeId: null } : {}),
    ...(q.get("tag") ? { tags: { some: { uid: q.get("tag")! } } } : {}),
    ...(search ? { OR: [{ visitor: { name: has } }, { visitor: { email: has } }, { messages: { some: { content: has, kind: { not: "EVENT" } } } }] } : {}),
  };
  const [rows, open, mine, unassigned, pending] = await Promise.all([
    prisma.conversation.findMany({
      where: beforeDate && !isNaN(beforeDate.getTime()) ? { AND: [where, { lastMessageAt: { lt: beforeDate } }] } : where,
      orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
      take: PAGE + 1,
      include: conversationInclude,
    }),
    prisma.conversation.count({ where: { companyId, status: "OPEN" } }),
    prisma.conversation.count({ where: { companyId, status: "OPEN", assigneeId: agent.id } }),
    prisma.conversation.count({ where: { companyId, status: "OPEN", assigneeId: null } }),
    prisma.conversation.count({ where: { companyId, status: "PENDING" } }),
  ]);
  return {
    conversations: rows.slice(0, PAGE).map(conversationDto),
    more: rows.length > PAGE,
    counts: { open, mine, unassigned, pending },
  };
});
