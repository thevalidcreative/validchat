import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { savedReplySchema } from "@/lib/schemas";

export const PATCH = agentRoute(async ({ companyId, req, params }) => {
  const input = await body(req, savedReplySchema);
  const clash = await prisma.savedReply.findFirst({ where: { companyId, shortcut: input.shortcut, uid: { not: params.id } } });
  if (clash) throw new ApiError(409, `/${input.shortcut} is already used.`, "taken");
  const { count } = await prisma.savedReply.updateMany({ where: { uid: params.id, companyId }, data: input });
  if (!count) throw new ApiError(404, "That saved reply was deleted.", "not_found");
});

export const DELETE = agentRoute(async ({ companyId, params }) => {
  await prisma.savedReply.deleteMany({ where: { uid: params.id, companyId } });
});
