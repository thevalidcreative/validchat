import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body, limit } from "@/lib/http";
import { createLink, emailField } from "@/lib/accounts";
import { agentName } from "@/lib/chat";
import { emailConfigured } from "@/lib/env";
import { sendMail } from "@/lib/mailer";

export const POST = agentRoute(async ({ agent, company, companyId, req }) => {
  await limit("invite-send", String(companyId), 30, 3600);
  const { email, role } = await body(req, z.object({ email: emailField, role: z.enum(["ADMIN", "AGENT"]) }));
  if (role === "ADMIN" && agent.role !== "OWNER") throw new ApiError(403, "Only the owner can add admins.", "forbidden");
  const existing = await prisma.agent.findUnique({ where: { email } });
  if (existing) throw new ApiError(409, existing.companyId === companyId && !existing.disabledAt ? "They're already on your team." : "That email already has an account.", "email_taken");
  await prisma.authToken.deleteMany({ where: { companyId, kind: "invite", email, usedAt: null } });
  const link = await createLink({ kind: "invite", email, role, companyId, hours: 24 * 7 });
  let emailed = false;
  if (emailConfigured()) {
    emailed = await sendMail({
      to: email,
      subject: `Join ${company.name} on ValidChat`,
      lines: [`${agentName(agent)} invited you to answer customer chats for ${company.name}.`, "The link works once and expires in 7 days."],
      action: { label: "Accept the invite", url: link.url },
    }).then(() => true, (error) => (console.error("Invite email failed:", error.message), false));
  }
  return { ...link, emailed };
}, "ADMIN");
