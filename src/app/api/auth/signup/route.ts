import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, assertSameOrigin, body, clientIp, limit, publicRoute } from "@/lib/http";
import { emailField, hashPassword, nameField, passwordField, startSession } from "@/lib/accounts";
import { normalizeDomain } from "@/lib/domains";
import { signupMode } from "@/lib/env";

const schema = z.object({
  name: nameField,
  company: z.string().trim().min(2, "Enter your business name").max(80),
  domain: z.string().trim().max(200).default(""),
  email: emailField,
  password: passwordField,
});

export const POST = publicRoute(async (req) => {
  assertSameOrigin(req);
  await limit("signup", clientIp(req), 10, 3600);
  const mode = signupMode();
  if (mode === "closed" || (mode === "first" && (await prisma.company.count()) > 0)) {
    throw new ApiError(403, "New accounts are turned off on this server. Ask its owner for an invite.", "signup_closed");
  }
  const input = await body(req, schema);
  const domain = input.domain ? normalizeDomain(input.domain) : null;
  if (input.domain && !domain) throw new ApiError(400, "Enter your website like example.com", "domain");
  if (await prisma.agent.findUnique({ where: { email: input.email } })) {
    throw new ApiError(409, "An account with this email already exists. Log in instead.", "email_taken");
  }
  const company = await prisma.company.create({
    data: {
      uid: randomUUID(),
      name: input.company,
      domain: domain ?? "",
      allowedDomains: domain ? [domain] : [],
      apiKey: randomUUID(),
      agents: { create: { uid: randomUUID(), name: input.name, email: input.email, password: await hashPassword(input.password), role: "OWNER" } },
    },
    include: { agents: true },
  });
  return startSession(company.agents[0].id);
});
