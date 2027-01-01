import type { ConversationDto, VisitorDto } from "@/lib/types";

export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function shortDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return clock(iso);
  return date.toLocaleDateString([], { day: "numeric", month: "short", ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
export const fullDate = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/** Anonymous visitors get a short code, so two of them can be told apart. */
export const visitorName = (v: VisitorDto | null) => v?.name || v?.email || (v ? `Visitor ${v.id.slice(0, 4).toUpperCase()}` : "Deleted visitor");

export const STATUS_LABEL: Record<ConversationDto["status"], string> = { OPEN: "Open", PENDING: "Waiting", RESOLVED: "Closed" };
export const fileSize = (bytes: number) => (bytes < 1_048_576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`);
