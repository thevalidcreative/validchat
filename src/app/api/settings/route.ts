import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Company } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { agentRoute, ApiError, body } from "@/lib/http";
import { normalizeDomain } from "@/lib/domains";
import { aiConfigured } from "@/lib/env";
import { officeHoursSchema, readOfficeHours, readWidgetConfig, widgetConfigSchema } from "@/lib/settings";
import { availability } from "@/lib/presence";
import { dropVisitors, toCompanyVisitors } from "@/lib/realtime";

const dto = (c: Company) => ({
  name: c.name,
  key: c.apiKey,
  allowedDomains: c.allowedDomains,
  widget: readWidgetConfig(c.widget),
  officeHours: readOfficeHours(c.officeHours),
  retentionDays: c.retentionDays,
  aiEnabled: c.aiEnabled,
  aiAvailable: aiConfigured(),
  widgetSeenAt: c.widgetSeenAt?.toISOString() ?? null,
  widgetSeenHost: c.widgetSeenHost,
});

export const GET = agentRoute(async ({ company }) => dto(company));

const schema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(80).optional(),
  allowedDomains: z.array(z.string().max(200)).max(20).optional(),
  widget: widgetConfigSchema.optional(),
  officeHours: officeHoursSchema.optional(),
  retentionDays: z.number().int().min(7, "Keep chats for at least 7 days").max(3650).nullable().optional(),
  aiEnabled: z.boolean().optional(),
  rotateKey: z.literal(true).optional(),
});

export const PATCH = agentRoute(async ({ companyId, req }) => {
  const { rotateKey, allowedDomains, ...rest } = await body(req, schema);
  const domains = allowedDomains?.map((d) => {
    const rule = normalizeDomain(d);
    if (!rule) throw new ApiError(400, `"${d}" isn't a domain. Use something like example.com`, "domain");
    return rule;
  });
  const company = await prisma.company.update({
    where: { id: companyId },
    data: { ...rest, ...(domains ? { allowedDomains: [...new Set(domains)] } : {}), ...(rotateKey ? { apiKey: randomUUID() } : {}) },
  });
  // Open chats must prove again that their site is still allowed.
  if (domains) dropVisitors(companyId);
  if (rest.officeHours) toCompanyVisitors(companyId, "availability", await availability(company));
  return dto(company);
}, "ADMIN");
