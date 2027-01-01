import { prisma } from "@/lib/prisma";
import { agentRoute } from "@/lib/http";

export const DELETE = agentRoute(async ({ companyId, params }) => {
  await prisma.authToken.deleteMany({ where: { uid: params.id, companyId, kind: "invite" } });
}, "ADMIN");
