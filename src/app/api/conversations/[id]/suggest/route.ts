import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, limit } from "@/lib/http";
import { findConversation, listMessages } from "@/lib/chat";
import { aiConfigured } from "@/lib/env";
import { suggestReply } from "@/lib/ai";

/** Returns a draft for the agent to edit. It is never sent automatically. */
export const POST = agentRoute(async ({ agent, company, companyId, params }) => {
  if (!aiConfigured() || !company.aiEnabled) throw new ApiError(404, "AI suggestions are turned off.", "ai_off");
  await limit("suggest", String(agent.id), 20, 300);
  const conv = await findConversation(companyId, params.id);
  const { messages } = await listMessages(conv.id, { limit: 30, visitorOnly: true });
  const articles = await prisma.article.findMany({ where: { companyId, published: true }, orderBy: { updatedAt: "desc" }, take: 30, select: { title: true, body: true } });
  return { suggestion: await suggestReply({ company: company.name, messages, articles }) };
});
