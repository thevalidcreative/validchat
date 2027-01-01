import { prisma } from "@/lib/prisma";
import { agentRoute } from "@/lib/http";
import { validTimezone } from "@/lib/settings";

type Row = Record<string, number | null>;

export const GET = agentRoute(async ({ companyId, req }) => {
  const q = new URL(req.url).searchParams;
  const days = [7, 30, 90].includes(Number(q.get("days"))) ? Number(q.get("days")) : 30;
  const tz = q.get("tz") && validTimezone(q.get("tz")!) ? q.get("tz")! : "UTC";
  const since = new Date(Date.now() - days * 86_400_000);
  const [totals, daily, ratings, agents] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT COUNT(*)::int AS "conversations",
        COUNT(*) FILTER (WHERE "status" = 'RESOLVED')::int AS "resolved",
        COUNT(*) FILTER (WHERE "firstVisitorAt" IS NOT NULL AND "firstResponseAt" IS NULL)::int AS "unanswered",
        (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM "firstResponseAt" - "firstVisitorAt")))::float AS "medianFirstReply"
      FROM "conversations" WHERE "companyId" = ${companyId} AND "createdAt" >= ${since}`,
    prisma.$queryRaw<{ day: string; count: number }[]>`
      SELECT TO_CHAR("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day", COUNT(*)::int AS "count"
      FROM "conversations" WHERE "companyId" = ${companyId} AND "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
    prisma.conversation.groupBy({ by: ["rating"], where: { companyId, ratedAt: { gte: since }, rating: { not: null } }, _count: true }),
    prisma.$queryRaw<{ name: string; replies: number; conversations: number }[]>`
      SELECT COALESCE(NULLIF(a."name", ''), SPLIT_PART(a."email", '@', 1)) AS "name", COUNT(*)::int AS "replies", COUNT(DISTINCT m."conversationId")::int AS "conversations"
      FROM "messages" m JOIN "agents" a ON a."id" = m."authorId"
      WHERE a."companyId" = ${companyId} AND m."kind" = 'MESSAGE' AND m."createdAt" >= ${since}
      GROUP BY a."id" ORDER BY "replies" DESC LIMIT 20`,
  ]);
  return { days, totals: totals[0], daily, ratings: ratings.map((r) => ({ rating: r.rating!, count: r._count })), agents };
});
