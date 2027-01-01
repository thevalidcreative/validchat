import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { body, limit, visitorRoute } from "@/lib/http";
import { visitorDto } from "@/lib/chat";
import { toTeam } from "@/lib/realtime";

const schema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.union([z.literal(""), z.email()]).optional(),
  consent: z.literal(true).optional(),
});

export const POST = visitorRoute(async ({ visitor, company, req }) => {
  await limit("identify", String(visitor.id), 20, 600);
  const { name, email, consent } = await body(req, schema);
  const updated = await prisma.visitor.update({
    where: { id: visitor.id },
    data: { ...(name ? { name } : {}), ...(email ? { email } : {}), ...(consent ? { consentAt: new Date() } : {}) },
  });
  toTeam(company.id, "visitor", visitorDto(updated));
  return { visitor: { name: updated.name, email: updated.email, consented: Boolean(updated.consentAt) } };
});
