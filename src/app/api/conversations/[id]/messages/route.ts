import { z } from "zod";
import { agentRoute, body, limit } from "@/lib/http";
import { conversationDto, findConversation, listMessages, MAX_FILES_PER_MESSAGE, MAX_MESSAGE_CHARS, sendAgentMessage } from "@/lib/chat";

const number = (value: string | null) => (value && /^\d{1,9}$/.test(value) ? Number(value) : undefined);

export const GET = agentRoute(async ({ companyId, req, params }) => {
  const q = new URL(req.url).searchParams;
  const conv = await findConversation(companyId, params.id);
  return { conversation: conversationDto(conv), ...(await listMessages(conv.id, { after: number(q.get("after")), before: number(q.get("before")) })) };
});

const schema = z
  .object({
    clientId: z.uuid(),
    body: z.string().trim().max(MAX_MESSAGE_CHARS),
    files: z.array(z.string()).max(MAX_FILES_PER_MESSAGE).default([]),
    note: z.boolean().default(false),
  })
  .refine((m) => m.body || m.files.length, "Write a message first");

export const POST = agentRoute(async ({ agent, companyId, req, params }) => {
  await limit("agent-send", String(agent.id), 120, 60);
  const input = await body(req, schema);
  return sendAgentMessage(agent, await findConversation(companyId, params.id), input);
});
