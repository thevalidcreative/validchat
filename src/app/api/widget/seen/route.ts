import { z } from "zod";
import { body, visitorRoute } from "@/lib/http";
import { markVisitorSeen } from "@/lib/chat";

/** "Delivered" means the message reached the browser; "read" means it was on screen. */
export const POST = visitorRoute(async ({ visitor, req }) => {
  const { seq, read } = await body(req, z.object({ seq: z.number().int().min(0), read: z.boolean() }));
  await markVisitorSeen(visitor.id, seq, read);
});
