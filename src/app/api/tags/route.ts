import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { agentRoute, body } from "@/lib/http";

export const GET = agentRoute(async ({ companyId }) => {
  const tags = await prisma.tag.findMany({ where: { companyId }, orderBy: { name: "asc" }, include: { _count: { select: { conversations: true } } } });
  return { tags: tags.map((t) => ({ id: t.uid, name: t.name, count: t._count.conversations })) };
});

export const POST = agentRoute(async ({ companyId, req }) => {
  const { name } = await body(req, z.object({ name: z.string().trim().toLowerCase().min(1, "Enter a tag name").max(30) }));
  const tag = await prisma.tag.upsert({ where: { companyId_name: { companyId, name } }, create: { uid: randomUUID(), companyId, name }, update: {} });
  return { tag: { id: tag.uid, name: tag.name } };
});
