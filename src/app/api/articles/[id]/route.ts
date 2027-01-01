import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { articleSchema } from "@/lib/schemas";

export const PATCH = agentRoute(async ({ companyId, req, params }) => {
  const data = await body(req, articleSchema);
  const { count } = await prisma.article.updateMany({ where: { uid: params.id, companyId }, data });
  if (!count) throw new ApiError(404, "That article was deleted.", "not_found");
});

export const DELETE = agentRoute(async ({ companyId, params }) => {
  await prisma.article.deleteMany({ where: { uid: params.id, companyId } });
});
