import { prisma } from "@/lib/prisma";
import { agentRoute } from "@/lib/http";

export const DELETE = agentRoute(async ({ companyId, params }) => {
  await prisma.tag.deleteMany({ where: { uid: params.id, companyId } });
}, "ADMIN");
