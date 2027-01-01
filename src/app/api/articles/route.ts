import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { agentRoute, body } from "@/lib/http";
import { articleSchema } from "@/lib/schemas";

export const GET = agentRoute(async ({ companyId }) => {
  const rows = await prisma.article.findMany({ where: { companyId }, orderBy: { updatedAt: "desc" } });
  return { articles: rows.map((a) => ({ id: a.uid, title: a.title, body: a.body, published: a.published, updatedAt: a.updatedAt.toISOString() })) };
});

export const POST = agentRoute(async ({ companyId, req }) => {
  const row = await prisma.article.create({ data: { uid: randomUUID(), companyId, ...(await body(req, articleSchema)) } });
  return { id: row.uid };
});
