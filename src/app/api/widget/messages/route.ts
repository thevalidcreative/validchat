import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, body, clientIp, limit, visitorRoute } from "@/lib/http";
import { currentConversation, listMessages, MAX_FILES_PER_MESSAGE, MAX_MESSAGE_CHARS, sendVisitorMessage } from "@/lib/chat";
import { availability } from "@/lib/presence";
import { readWidgetConfig } from "@/lib/settings";

/** Older messages, for scrolling back. */
export const GET = visitorRoute(async ({ visitor, req }) => {
  const before = Number(new URL(req.url).searchParams.get("before"));
  const conv = await currentConversation(visitor.id);
  if (!conv || !Number.isInteger(before)) return { messages: [], more: false };
  return listMessages(conv.id, { before, visitorOnly: true });
});

/** Query strings can hold private tokens, so only the path is kept. */
function cleanUrl(value: string | undefined, site: string): string | undefined {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.host === site && /^https?:$/.test(url.protocol) ? (url.origin + url.pathname).slice(0, 500) : undefined;
}

const schema = z
  .object({
    clientId: z.uuid(),
    body: z.string().trim().max(MAX_MESSAGE_CHARS),
    files: z.array(z.string()).max(MAX_FILES_PER_MESSAGE).default([]),
    startNew: z.boolean().default(false),
    page: z.object({ url: z.string().max(2000), title: z.string().max(300) }).partial().optional(),
  })
  .refine((m) => m.body || m.files.length, "Write a message first");

export const POST = visitorRoute(async ({ visitor, company, req }) => {
  await limit("visitor-send", String(visitor.id), 20, 60);
  await limit("visitor-send-ip", clientIp(req), 60, 60);
  const input = await body(req, schema);
  const config = readWidgetConfig(company.widget);
  if (config.requireConsent && !visitor.consentAt) throw new ApiError(403, "Please accept the privacy notice first.", "consent_required");
  const { status } = await availability(company);
  if (!visitor.email && (config.askContact === "required" || status === "closed")) {
    throw new ApiError(400, "Please leave your email so the team can reply.", "contact_required");
  }
  const pageUrl = cleanUrl(input.page?.url, visitor.site);
  if (pageUrl) await prisma.visitor.updateMany({ where: { id: visitor.id }, data: { pageUrl, pageTitle: input.page?.title?.slice(0, 150) } });
  return sendVisitorMessage(visitor, { ...input, source: status === "closed" ? "offline" : "chat" });
});
