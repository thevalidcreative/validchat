import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, body, limit, visitorRoute } from "@/lib/http";
import { addEvent, currentConversation, queueWebhooks } from "@/lib/chat";

export const POST = visitorRoute(async ({ visitor, company, req }) => {
  await limit("rating", String(visitor.id), 10, 600);
  const { rating, comment } = await body(req, z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }));
  const conv = await currentConversation(visitor.id);
  if (!conv) throw new ApiError(404, "There is no conversation to rate.", "not_found");
  await prisma.$transaction(async (db) => {
    await db.conversation.update({ where: { id: conv.id }, data: { rating, ratedAt: new Date(), ...(comment ? { ratingComment: comment } : {}) } });
    if (rating !== conv.rating || comment) await queueWebhooks(db, company.id, "conversation.rated", { conversationId: conv.id });
  });
  if (rating !== conv.rating || comment) await addEvent(conv.id, undefined, `Visitor rated this ${rating} out of 5${comment ? `: “${comment}”` : ""}`);
});
