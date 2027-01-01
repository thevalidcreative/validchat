import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, assertSameOrigin, body, clientIp, limit, publicRoute } from "@/lib/http";
import { createLink, emailField } from "@/lib/accounts";
import { emailConfigured } from "@/lib/env";
import { sendMail } from "@/lib/mailer";

export const POST = publicRoute(async (req) => {
  assertSameOrigin(req);
  if (!emailConfigured()) throw new ApiError(503, "This server can't send email. Ask an admin on your team for a reset link.", "no_email");
  await limit("forgot-ip", clientIp(req), 10, 3600);
  const { email } = await body(req, z.object({ email: emailField }));
  await limit("forgot", email, 3, 3600);
  const agent = await prisma.agent.findUnique({ where: { email } });
  if (agent && !agent.disabledAt) {
    const link = await createLink({ kind: "reset", email, companyId: agent.companyId, agentId: agent.id, hours: 1 });
    // Not awaited: a slower answer would reveal that the account exists.
    sendMail({
      to: email,
      subject: "Reset your ValidChat password",
      lines: ["Use the button below to choose a new password. The link works once and expires in an hour.", "If you didn't ask for this, you can ignore it."],
      action: { label: "Choose a new password", url: link.url },
    }).catch((error) => console.error("Reset email failed:", error.message));
  }
  return { ok: true };
});
