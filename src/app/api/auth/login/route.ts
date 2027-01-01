import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, assertSameOrigin, body, clientIp, limit, publicRoute } from "@/lib/http";
import { checkPassword, emailField, startSession } from "@/lib/accounts";

export const POST = publicRoute(async (req) => {
  assertSameOrigin(req);
  await limit("login-ip", clientIp(req), 30, 900);
  const input = await body(req, z.object({ email: emailField, password: z.string().max(200) }));
  await limit("login", input.email, 10, 900);
  const agent = await prisma.agent.findUnique({ where: { email: input.email } });
  const ok = await checkPassword(input.password, agent);
  if (!agent || !ok || agent.disabledAt) throw new ApiError(401, "That email and password don't match.", "bad_login");
  return startSession(agent.id);
});
