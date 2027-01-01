import { agentRoute, limit } from "@/lib/http";
import { storeUpload } from "@/lib/files";

export const POST = agentRoute(async ({ agent, companyId, req }) => {
  await limit("agent-upload", String(agent.id), 60, 3600);
  return { file: await storeUpload(req, { companyId, agentId: agent.id }) };
});
