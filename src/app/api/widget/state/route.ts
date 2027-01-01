import { prisma } from "@/lib/prisma";
import { visitorRoute } from "@/lib/http";
import { currentConversation, listMessages, visitorConversationDto } from "@/lib/chat";
import { availability } from "@/lib/presence";
import { readWidgetConfig } from "@/lib/settings";

/** Everything the chat window needs when it opens, reconnects or polls. */
export const GET = visitorRoute(async ({ visitor, company, req }) => {
  const after = new URL(req.url).searchParams.get("after");
  const conv = await currentConversation(visitor.id);
  const [status, articles, page] = await Promise.all([
    availability(company),
    prisma.article.count({ where: { companyId: company.id, published: true } }),
    conv
      ? listMessages(conv.id, { visitorOnly: true, ...(after && /^\d{1,9}$/.test(after) ? { after: Number(after) } : {}) })
      : { messages: [], more: false },
  ]);
  const { color, title, greeting, awayMessage, askContact, requireConsent, privacyUrl, theme, language } = readWidgetConfig(company.widget);
  return {
    config: { color, title: title || company.name, greeting, awayMessage, askContact, requireConsent, privacyUrl, theme, language },
    availability: status,
    hasArticles: articles > 0,
    visitor: { name: visitor.name, email: visitor.email, consented: Boolean(visitor.consentAt) },
    conversation: conv && visitorConversationDto(conv),
    ...page,
  };
});
