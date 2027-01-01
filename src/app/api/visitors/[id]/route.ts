import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { eraseVisitor, visitorDto } from "@/lib/chat";
import { toTeam } from "@/lib/realtime";

async function find(companyId: number, uid: string) {
  const visitor = await prisma.visitor.findFirst({ where: { uid, companyId } });
  if (!visitor) throw new ApiError(404, "That visitor doesn't exist or was deleted.", "not_found");
  return visitor;
}

const schema = z.object({
  name: z.string().trim().max(80).transform((v) => v || null),
  email: z.union([z.literal("").transform(() => null), z.email().max(200)]),
});

export const PATCH = agentRoute(async ({ companyId, req, params }) => {
  const visitor = await find(companyId, params.id);
  const dto = visitorDto(await prisma.visitor.update({ where: { id: visitor.id }, data: await body(req, schema) }));
  toTeam(companyId, "visitor", dto);
  return { visitor: dto };
});

export const DELETE = agentRoute(async ({ companyId, params }) => eraseVisitor(await find(companyId, params.id)), "ADMIN");
