import { prisma } from "./prisma";

/**
 * Fixed-window limiter kept in PostgreSQL, so it holds across restarts and
 * several servers. Returns true while the caller is within the limit.
 */
export async function withinLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "rate_limits" ("key", "count", "resetAt")
    VALUES (${key}, 1, NOW() AT TIME ZONE 'UTC' + ${windowSeconds} * INTERVAL '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limits"."resetAt" <= NOW() AT TIME ZONE 'UTC' THEN 1 ELSE "rate_limits"."count" + 1 END,
      "resetAt" = CASE WHEN "rate_limits"."resetAt" <= NOW() AT TIME ZONE 'UTC' THEN EXCLUDED."resetAt" ELSE "rate_limits"."resetAt" END
    RETURNING "count"`;
  return rows[0].count <= limit;
}
