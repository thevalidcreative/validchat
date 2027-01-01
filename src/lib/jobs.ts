import type { Job, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type Db = Prisma.TransactionClient;
const MAX_ATTEMPTS = 5;
const LEASE_MS = 2 * 60_000;

/** Adds work in the caller's transaction, so it exists only if the change it is about does. */
export async function enqueue(db: Db, kind: string, payload: Prisma.InputJsonObject, opts: { delayMs?: number; dedupeKey?: string } = {}) {
  await db.job.createMany({
    data: [{ kind, payload, dedupeKey: opts.dedupeKey, runAt: new Date(Date.now() + (opts.delayMs ?? 0)) }],
    skipDuplicates: true,
  });
}

/** Takes one due job. The lease means a crash only delays it. */
async function claim(): Promise<Job | null> {
  const lease = new Date(Date.now() + LEASE_MS);
  const rows = await prisma.$queryRaw<Job[]>`
    UPDATE "jobs" SET "runAt" = ${lease}, "attempts" = "attempts" + 1, "dedupeKey" = NULL
    WHERE "id" = (
      SELECT "id" FROM "jobs" WHERE "failedAt" IS NULL AND "runAt" <= ${new Date()}
      ORDER BY "runAt" LIMIT 1 FOR UPDATE SKIP LOCKED
    ) RETURNING *`;
  return rows[0] ?? null;
}

export async function runDueJobs(handlers: Record<string, (payload: never, attempt: number) => Promise<void>>, max = 20): Promise<number> {
  let done = 0;
  for (; done < max; done++) {
    const job = await claim();
    if (!job) break;
    try {
      const handler = handlers[job.kind];
      if (!handler) throw new Error(`No handler for ${job.kind}`);
      await handler(job.payload as never, job.attempts);
      await prisma.job.deleteMany({ where: { id: job.id } });
    } catch (error) {
      const gaveUp = job.attempts >= MAX_ATTEMPTS;
      await prisma.job.updateMany({
        where: { id: job.id },
        data: {
          lastError: String((error as Error).message).slice(0, 500),
          failedAt: gaveUp ? new Date() : null,
          runAt: new Date(Date.now() + 15_000 * 4 ** (job.attempts - 1)),
        },
      });
    }
  }
  return done;
}
