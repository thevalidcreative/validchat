import { prisma } from "@/lib/prisma";
import { agentRoute, limit } from "@/lib/http";
import { agentName } from "@/lib/chat";

const BATCH = 200;
const COLUMNS = ["conversation", "status", "visitor_name", "visitor_email", "site", "tags", "rating", "message_at", "kind", "from", "author", "message", "files"];

/** Quotes a cell, and defuses text a spreadsheet would run as a formula. */
function cell(value: unknown): string {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Streams every conversation, a batch at a time, as CSV (one row per message) or JSON lines. */
export const GET = agentRoute(async ({ companyId, req }) => {
  await limit("export", String(companyId), 10, 3600);
  const csv = new URL(req.url).searchParams.get("format") !== "json";
  async function* lines() {
    if (csv) yield "\ufeff" + COLUMNS.join(",") + "\r\n";
    for (let cursor = 0; ; ) {
      const batch = await prisma.conversation.findMany({
        where: { companyId, id: { gt: cursor } },
        orderBy: { id: "asc" },
        take: BATCH,
        include: { visitor: true, tags: true, messages: { orderBy: { seq: "asc" }, include: { author: true, attachments: { select: { name: true } } } } },
      });
      for (const c of batch) {
        const head = { conversation: c.uid, status: c.status, visitor_name: c.visitor?.name, visitor_email: c.visitor?.email, site: c.visitor?.site, tags: c.tags.map((t) => t.name), rating: c.rating };
        const messages = c.messages.map((m) => ({
          message_at: m.createdAt.toISOString(),
          kind: m.kind.toLowerCase(),
          from: m.senderType.toLowerCase(),
          author: m.author && agentName(m.author),
          message: m.content,
          files: m.attachments.map((a) => a.name),
        }));
        if (!csv) yield JSON.stringify({ ...head, rating_comment: c.ratingComment, created_at: c.createdAt, messages }) + "\n";
        else
          for (const m of messages) {
            const row = { ...head, tags: head.tags.join("; "), ...m, files: m.files.join("; ") } as Record<string, unknown>;
            yield COLUMNS.map((k) => cell(row[k])).join(",") + "\r\n";
          }
      }
      if (batch.length < BATCH) return;
      cursor = batch.at(-1)!.id;
    }
  }
  const iterator = lines();
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async pull(controller) {
      const { value, done } = await iterator.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
  });
  const name = `validchat-${new Date().toISOString().slice(0, 10)}.${csv ? "csv" : "jsonl"}`;
  return new Response(stream, {
    headers: { "content-type": csv ? "text/csv; charset=utf-8" : "application/x-ndjson", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
  });
}, "ADMIN");
