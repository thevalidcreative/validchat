import { randomUUID } from "node:crypto";
import type { Agent, Attachment, Conversation, Message, MessageKind, Prisma, Tag, Visitor } from "@prisma/client";
import { prisma } from "./prisma";
import { ApiError } from "./http";
import { enqueue } from "./jobs";
import { emailConfigured } from "./env";
import { fileDto, MAX_FILES_PER_MESSAGE } from "./files";
import { seenRecently } from "./presence";
import { toTeam, toVisitor } from "./realtime";
import type { ConversationDto, MessageDto, VisitorConversationDto, VisitorDto } from "./types";

type Db = Prisma.TransactionClient;
export const MAX_MESSAGE_CHARS = 5000;

export const agentName = (agent: { name: string; email: string }) => agent.name || agent.email.split("@")[0];

const messageInclude = { attachments: { omit: { data: true }, orderBy: { id: "asc" } }, author: true } as const;
type FullMessage = Message & { attachments: Omit<Attachment, "data">[]; author: Agent | null };

export const conversationInclude = { visitor: true, assignee: true, tags: { orderBy: { name: "asc" } } } as const;
type FullConversation = Conversation & { visitor: Visitor | null; assignee: Agent | null; tags: Tag[] };

export function messageDto(m: FullMessage): MessageDto {
  return {
    id: m.uid,
    clientId: m.clientId,
    seq: m.seq,
    kind: m.kind,
    from: m.senderType === "AGENT" ? "agent" : "visitor",
    author: m.author ? agentName(m.author) : null,
    body: m.content,
    files: m.attachments.map(fileDto),
    at: m.createdAt.toISOString(),
  };
}

export function visitorDto(v: Visitor): VisitorDto {
  return {
    id: v.uid,
    name: v.name,
    email: v.email,
    online: seenRecently(v.lastSeenAt),
    site: v.site,
    pageUrl: v.pageUrl,
    pageTitle: v.pageTitle,
    locale: v.locale,
    consentAt: v.consentAt?.toISOString() ?? null,
    firstSeenAt: v.createdAt.toISOString(),
    lastSeenAt: v.lastSeenAt.toISOString(),
  };
}

export function conversationDto(c: FullConversation): ConversationDto {
  return {
    id: c.uid,
    status: c.status,
    source: c.source,
    assignee: c.assignee ? { id: c.assignee.uid, name: agentName(c.assignee) } : null,
    tags: c.tags.map((t) => ({ id: t.uid, name: t.name })),
    visitor: c.visitor ? visitorDto(c.visitor) : null,
    lastText: c.lastMessageText,
    lastAt: c.lastMessageAt.toISOString(),
    lastSeq: c.lastSeq,
    lastFrom: c.lastAgentSeq > c.lastVisitorSeq ? "agent" : "visitor",
    unread: c.lastVisitorSeq > c.agentReadSeq,
    visitorReadSeq: c.visitorReadSeq,
    visitorDeliveredSeq: c.visitorDeliveredSeq,
    rating: c.rating,
    ratingComment: c.ratingComment,
    createdAt: c.createdAt.toISOString(),
  };
}

export function visitorConversationDto(c: FullConversation): VisitorConversationDto {
  return {
    id: c.uid,
    resolved: c.status === "RESOLVED",
    assignee: c.assignee ? agentName(c.assignee) : null,
    lastSeq: c.lastSeq,
    agentReadSeq: c.agentReadSeq,
    visitorReadSeq: c.visitorReadSeq,
    rating: c.rating,
  };
}

/** Looks a conversation up inside one company. Anything else is a 404, never a hint that it exists. */
export async function findConversation(companyId: number, uid: string): Promise<FullConversation> {
  const found = await prisma.conversation.findFirst({ where: { uid, companyId }, include: conversationInclude });
  if (!found) throw new ApiError(404, "That conversation doesn't exist or was deleted.", "not_found");
  return found;
}

const LATEST = [{ lastMessageAt: "desc" }, { id: "desc" }] satisfies Prisma.ConversationOrderByWithRelationInput[];

/** The conversation with the newest message, which is the one the widget shows. */
export const currentConversation = (visitorId: number) =>
  prisma.conversation.findFirst({ where: { visitorId }, orderBy: LATEST, include: conversationInclude });

export async function listMessages(
  conversationId: number,
  opts: { after?: number; before?: number; limit?: number; visitorOnly?: boolean } = {},
): Promise<{ messages: MessageDto[]; more: boolean }> {
  const limit = opts.limit ?? 50;
  const forward = opts.after !== undefined;
  const rows = await prisma.message.findMany({
    where: {
      conversationId,
      ...(opts.visitorOnly ? { kind: "MESSAGE" } : {}),
      seq: { ...(forward ? { gt: opts.after } : {}), ...(opts.before !== undefined ? { lt: opts.before } : {}) },
    },
    orderBy: { seq: forward ? "asc" : "desc" },
    take: limit + 1,
    include: messageInclude,
  });
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  if (!forward) page.reverse();
  return { messages: page.map(messageDto), more };
}

type Append = {
  kind?: MessageKind;
  sender: "AGENT" | "VISITOR";
  authorId?: number;
  clientId?: string;
  body: string;
  files?: { uids: string[]; owner: { visitorId: number } | { agentId: number } };
};

/**
 * Adds one message. The row lock serialises writers, so seq has no gaps or
 * duplicates and a client can tell when it has missed something. It is NO KEY
 * UPDATE because the plain form also blocks other writers' foreign-key checks,
 * which can deadlock.
 */
async function append(db: Db, conversationId: number, input: Append): Promise<FullMessage> {
  await db.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conversationId} FOR NO KEY UPDATE`;
  const conv = await db.conversation.findUniqueOrThrow({ where: { id: conversationId } });
  const seq = conv.lastSeq + 1;
  const kind = input.kind ?? "MESSAGE";
  const now = new Date();
  const message = await db.message.create({
    data: {
      uid: randomUUID(),
      conversationId,
      seq,
      kind,
      clientId: input.clientId,
      senderType: input.sender,
      authorId: input.authorId,
      content: input.body,
      createdAt: now,
    },
  });
  const uids = input.files?.uids ?? [];
  let text = input.body;
  if (uids.length) {
    const claimed = await db.attachment.updateMany({
      where: { uid: { in: uids }, companyId: conv.companyId, messageId: null, ...input.files!.owner },
      data: { messageId: message.id, conversationId },
    });
    if (claimed.count !== new Set(uids).size) throw new ApiError(400, "A file is no longer available. Attach it again.", "file_missing");
    text ||= (await db.attachment.findFirst({ where: { messageId: message.id }, select: { name: true } }))!.name;
  }

  const data: Prisma.ConversationUpdateInput = { lastSeq: seq };
  if (kind === "MESSAGE") {
    data.lastMessageAt = now;
    data.lastMessageText = text.replace(/\s+/g, " ").slice(0, 140);
    if (input.sender === "VISITOR") {
      data.lastVisitorSeq = seq;
      data.visitorReadSeq = seq;
      data.visitorDeliveredSeq = seq;
      data.firstVisitorAt = conv.firstVisitorAt ?? now;
      if (conv.status !== "OPEN") {
        data.status = "OPEN";
        data.resolvedAt = null;
      }
    } else {
      data.lastAgentSeq = seq;
      data.agentReadSeq = seq;
      if (conv.firstVisitorAt) data.firstResponseAt = conv.firstResponseAt ?? now;
    }
  }
  await db.conversation.update({ where: { id: conversationId }, data });
  return db.message.findUniqueOrThrow({ where: { id: message.id }, include: messageInclude });
}

/** Queues a webhook delivery for every endpoint that listens for this event. */
export async function queueWebhooks(db: Db, companyId: number, event: string, ids: { conversationId: number; messageId?: number }) {
  const hooks = await db.webhook.findMany({ where: { companyId, enabled: true, events: { has: event } }, select: { id: true } });
  for (const hook of hooks) {
    await enqueue(db, "webhook", { webhookId: hook.id, event, deliveryId: randomUUID(), ...ids });
  }
}

export async function loadConversation(id: number): Promise<FullConversation> {
  return prisma.conversation.findUniqueOrThrow({ where: { id }, include: conversationInclude });
}

/** Sends the new state of a conversation to the team and, unless it's internal, the visitor. */
export async function announce(conversationId: number, message?: FullMessage, opts: { teamOnly?: boolean } = {}) {
  const conv = await loadConversation(conversationId);
  const dto = message && messageDto(message);
  toTeam(conv.companyId, "update", { conversation: conversationDto(conv), message: dto });
  if (conv.visitorId && !opts.teamOnly && message?.kind !== "NOTE") {
    // An event (closed, reopened) changes the chat's state, but its text is for the team only.
    toVisitor(conv.visitorId, "update", { conversation: visitorConversationDto(conv), message: message?.kind === "MESSAGE" ? dto : undefined });
  }
  return conv;
}

export async function sendVisitorMessage(
  visitor: Visitor,
  input: { clientId: string; body: string; files?: string[]; startNew?: boolean; source?: "chat" | "offline" },
) {
  const result = await prisma.$transaction(async (db) => {
    // Locking the visitor stops a double send from opening two conversations.
    const locked = await db.$queryRaw<unknown[]>`SELECT "id" FROM "visitors" WHERE "id" = ${visitor.id} FOR NO KEY UPDATE`;
    if (!locked.length) throw new ApiError(401, "This chat session has expired.", "token_expired");
    const existing = await db.message.findFirst({
      where: { clientId: input.clientId, conversation: { visitorId: visitor.id } },
      include: messageInclude,
    });
    if (existing) return { message: existing, duplicate: true };

    let conv = input.startNew ? null : await db.conversation.findFirst({ where: { visitorId: visitor.id }, orderBy: LATEST });
    const created = !conv;
    conv ??= await db.conversation.create({
      data: { uid: randomUUID(), companyId: visitor.companyId, visitorId: visitor.id, source: input.source ?? "chat" },
    });
    const message = await append(db, conv.id, {
      sender: "VISITOR",
      clientId: input.clientId,
      body: input.body,
      files: { uids: input.files ?? [], owner: { visitorId: visitor.id } },
    });
    const ids = { conversationId: conv.id, messageId: message.id };
    if (created) await queueWebhooks(db, visitor.companyId, "conversation.created", ids);
    await queueWebhooks(db, visitor.companyId, "message.created", ids);
    if (emailConfigured()) await enqueue(db, "email.team", { conversationId: conv.id }, { delayMs: 60_000, dedupeKey: `team:${conv.id}` });
    return { message, duplicate: false };
  });
  const conv = result.duplicate ? await loadConversation(result.message.conversationId) : await announce(result.message.conversationId, result.message);
  return { message: messageDto(result.message), conversation: visitorConversationDto(conv) };
}

export async function sendAgentMessage(
  agent: Agent,
  conv: FullConversation,
  input: { clientId: string; body: string; files?: string[]; note?: boolean },
) {
  const result = await prisma.$transaction(async (db) => {
    await db.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conv.id} FOR NO KEY UPDATE`;
    const existing = await db.message.findUnique({
      where: { conversationId_clientId: { conversationId: conv.id, clientId: input.clientId } },
      include: messageInclude,
    });
    if (existing) return { message: existing, duplicate: true };
    const message = await append(db, conv.id, {
      kind: input.note ? "NOTE" : "MESSAGE",
      sender: "AGENT",
      authorId: agent.id,
      clientId: input.clientId,
      body: input.body,
      files: { uids: input.files ?? [], owner: { agentId: agent.id } },
    });
    if (!input.note) {
      // First person to reply picks the conversation up.
      await db.conversation.updateMany({ where: { id: conv.id, assigneeId: null }, data: { assigneeId: agent.id } });
      await queueWebhooks(db, conv.companyId, "message.created", { conversationId: conv.id, messageId: message.id });
      if (emailConfigured() && conv.visitor?.email) {
        await enqueue(db, "email.visitor", { conversationId: conv.id }, { delayMs: 120_000, dedupeKey: `visitor:${conv.id}` });
      }
    }
    return { message, duplicate: false };
  });
  const fresh = result.duplicate ? await loadConversation(conv.id) : await announce(conv.id, result.message);
  return { message: messageDto(result.message), conversation: conversationDto(fresh) };
}

/** Writes a team-only line such as "Sam closed this" into the timeline. */
export async function addEvent(conversationId: number, agentId: number | undefined, body: string) {
  const message = await prisma.$transaction((db) =>
    append(db, conversationId, { kind: "EVENT", sender: agentId ? "AGENT" : "VISITOR", authorId: agentId, body }),
  );
  return announce(conversationId, message);
}

/** Read and delivered marks only ever move forward, and never past what exists. */
export async function markVisitorSeen(visitorId: number, seq: number, read: boolean) {
  const conv = await prisma.conversation.findFirst({ where: { visitorId }, orderBy: LATEST });
  if (!conv) return;
  const to = Math.min(seq, conv.lastSeq);
  const moved = await prisma.$executeRaw`
    UPDATE "conversations" SET
      "visitorDeliveredSeq" = GREATEST("visitorDeliveredSeq", ${to}),
      "visitorReadSeq" = GREATEST("visitorReadSeq", ${read ? to : 0})
    WHERE "id" = ${conv.id} AND ("visitorDeliveredSeq" < ${to} OR "visitorReadSeq" < ${read ? to : 0})`;
  if (moved) await announce(conv.id, undefined, { teamOnly: !read });
}

export async function markAgentRead(conv: Conversation, seq: number) {
  const moved = await prisma.conversation.updateMany({
    where: { id: conv.id, agentReadSeq: { lt: Math.min(seq, conv.lastSeq) } },
    data: { agentReadSeq: Math.min(seq, conv.lastSeq) },
  });
  if (moved.count) await announce(conv.id);
}

/** Removes a conversation with its messages and files. */
export async function deleteConversations(db: Db, where: Prisma.ConversationWhereInput) {
  const ids = (await db.conversation.findMany({ where, select: { id: true } })).map((c) => c.id);
  await db.attachment.deleteMany({ where: { conversationId: { in: ids } } });
  await db.message.deleteMany({ where: { conversationId: { in: ids } } });
  await db.conversation.deleteMany({ where: { id: { in: ids } } });
  return ids.length;
}

/** Erases a visitor: their details, conversations, messages and files. */
export async function eraseVisitor(visitor: Visitor) {
  const uids = (await prisma.conversation.findMany({ where: { visitorId: visitor.id }, select: { uid: true } })).map((c) => c.uid);
  await prisma.$transaction(async (db) => {
    await db.$queryRaw`SELECT "id" FROM "visitors" WHERE "id" = ${visitor.id} FOR NO KEY UPDATE`;
    await deleteConversations(db, { visitorId: visitor.id });
    await db.visitor.deleteMany({ where: { id: visitor.id } });
  });
  toTeam(visitor.companyId, "deleted", { ids: uids });
  toVisitor(visitor.id, "erased", {});
}

export { MAX_FILES_PER_MESSAGE };
