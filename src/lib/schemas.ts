import { z } from "zod";
import { WEBHOOK_EVENTS } from "./settings";

export const savedReplySchema = z.object({
  shortcut: z
    .string()
    .trim()
    .toLowerCase()
    .transform((s) => s.replace(/^\//, ""))
    .pipe(z.string().regex(/^[a-z0-9-]{1,30}$/, "Use letters, numbers and dashes")),
  body: z.string().trim().min(1, "Write the reply").max(5000),
});

export const articleSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(150),
  body: z.string().trim().max(20_000),
  published: z.boolean(),
});

export const webhookSchema = z.object({
  url: z.string().trim().max(500),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, "Choose at least one event"),
  enabled: z.boolean().default(true),
});
