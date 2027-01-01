import type { Company } from "@prisma/client";
import { prisma } from "./prisma";
import { readOfficeHours } from "./settings";
import { isOpen, nextOpening } from "./office-hours";
import type { Availability } from "./types";

/** Connected clients refresh lastSeenAt every 30 seconds, so 75 allows one miss. */
export const ONLINE_MS = 75_000;
export const seenRecently = (at: Date | null | undefined) => Boolean(at && Date.now() - at.getTime() < ONLINE_MS);

export async function availability(company: Pick<Company, "id" | "officeHours">): Promise<Availability> {
  const hours = readOfficeHours(company.officeHours);
  if (!isOpen(hours)) return { status: "closed", opensAt: nextOpening(hours)?.toISOString() ?? null };
  const online = await prisma.agent.count({
    where: { companyId: company.id, disabledAt: null, away: false, lastSeenAt: { gt: new Date(Date.now() - ONLINE_MS) } },
  });
  return { status: online ? "online" : "away", opensAt: null };
}
