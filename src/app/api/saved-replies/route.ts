import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { savedReplySchema } from "@/lib/schemas";

export const GET = agentRoute(async ({ companyId }) => {
  const rows = await prisma.savedReply.findMany({ where: { companyId }, orderBy: { shortcut: "asc" } });
  return { replies: rows.map((r) => ({ id: r.uid, shortcut: r.shortcut, body: r.body })) };
});

export const POST = agentRoute(async ({ companyId, req }) => {
  const input = await body(req, savedReplySchema);
  if (await prisma.savedReply.findUnique({ where: { companyId_shortcut: { companyId, shortcut: input.shortcut } } })) {
    throw new ApiError(409, `/${input.shortcut} is already used.`, "taken");
  }
  const row = await prisma.savedReply.create({ data: { uid: randomUUID(), companyId, ...input } });
  return { id: row.uid };
});
