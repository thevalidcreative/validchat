import { z } from "zod";
import { agentRoute, body } from "@/lib/http";
import { findConversation, markAgentRead } from "@/lib/chat";

export const POST = agentRoute(async ({ companyId, req, params }) => {
  const { seq } = await body(req, z.object({ seq: z.number().int().min(0) }));
  await markAgentRead(await findConversation(companyId, params.id), seq);
});
