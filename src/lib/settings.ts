import { z } from "zod";

export const LANGUAGES = { en: "English", es: "Español", fr: "Français", de: "Deutsch", pt: "Português" } as const;
export type Language = keyof typeof LANGUAGES;
const languageKeys = Object.keys(LANGUAGES) as [Language, ...Language[]];

/** Everything the owner can change about the widget. Empty text means "use the translated default". */
export const widgetConfigSchema = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0f5c4a"),
  position: z.enum(["right", "left"]).default("right"),
  offset: z.number().int().min(0).max(200).default(20),
  theme: z.enum(["auto", "light", "dark"]).default("auto"),
  language: z.enum(["auto", ...languageKeys]).default("auto"),
  title: z.string().trim().max(60).default(""),
  greeting: z.string().trim().max(300).default(""),
  awayMessage: z.string().trim().max(300).default(""),
  launcherLabel: z.string().trim().max(30).default(""),
  askContact: z.enum(["no", "optional", "required"]).default("optional"),
  requireConsent: z.boolean().default(false),
  privacyUrl: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(300)]).default(""),
});
export type WidgetConfig = z.infer<typeof widgetConfigSchema>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5][05]$/, "Use a time in 5-minute steps");
const daySchema = z.object({ on: z.boolean(), from: time, to: time });

export function validTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const weekday = { on: true, from: "09:00", to: "17:00" };
const weekend = { on: false, from: "09:00", to: "17:00" };

/** days[0] is Sunday, as in Date.getDay(). "00:00" as an end time means midnight. */
export const officeHoursSchema = z
  .object({
    enabled: z.boolean().default(false),
    timezone: z.string().refine(validTimezone, "Unknown time zone").default("UTC"),
    days: z.array(daySchema).length(7).default([weekend, weekday, weekday, weekday, weekday, weekday, weekend]),
  })
  .refine((h) => h.days.every((d) => !d.on || d.to === "00:00" || d.to > d.from), {
    message: "Closing time must be after opening time",
    path: ["days"],
  });
export type OfficeHours = z.infer<typeof officeHoursSchema>;

/** Stored JSON may predate a field, so fall back to defaults rather than failing. */
export function readWidgetConfig(json: unknown): WidgetConfig {
  const parsed = widgetConfigSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : widgetConfigSchema.parse({});
}
export function readOfficeHours(json: unknown): OfficeHours {
  const parsed = officeHoursSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : officeHoursSchema.parse({});
}

export const WEBHOOK_EVENTS = ["conversation.created", "message.created", "conversation.resolved", "conversation.rated"] as const;
