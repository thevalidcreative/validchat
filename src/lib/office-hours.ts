import type { OfficeHours } from "./settings";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STEP = 5 * 60_000;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

function checker(hours: OfficeHours) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: hours.timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return (at: Date) => {
    const parts = Object.fromEntries(format.formatToParts(at).map((p) => [p.type, p.value]));
    const day = hours.days[DAYS.indexOf(parts.weekday)];
    const now = Number(parts.hour) * 60 + Number(parts.minute);
    return day.on && now >= minutes(day.from) && now < (minutes(day.to) || 1440);
  };
}

export function isOpen(hours: OfficeHours, at = new Date()): boolean {
  return !hours.enabled || checker(hours)(at);
}

/** Next opening moment within 8 days. Walks real instants, so clock changes are handled. */
export function nextOpening(hours: OfficeHours, at = new Date()): Date | null {
  if (!hours.enabled || !hours.days.some((d) => d.on)) return null;
  const open = checker(hours);
  let t = Math.ceil(at.getTime() / STEP) * STEP;
  for (const end = t + 8 * 86_400_000; t <= end; t += STEP) {
    if (open(new Date(t))) return new Date(t);
  }
  return null;
}
