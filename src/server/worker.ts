import { prisma } from "../lib/prisma";
import { runDueJobs } from "../lib/jobs";
import { baseUrl, emailConfigured } from "../lib/env";
import { sendMail } from "../lib/mailer";
import { deliver } from "../lib/webhooks";
import { agentName, conversationDto, conversationInclude, deleteConversations, listMessages } from "../lib/chat";

type ConvRef = { conversationId: number };
type HookRef = ConvRef & { webhookId: number; event: string; deliveryId: string; messageId?: number };

const load = (id: number) =>
  prisma.conversation.findUnique({ where: { id }, include: { ...conversationInclude, company: true } });

/** Tells the team about messages nobody has read a minute after they arrived. */
async function emailTeam({ conversationId }: ConvRef) {
  const conv = await load(conversationId);
  if (!conv || !emailConfigured() || conv.agentReadSeq >= conv.lastVisitorSeq) return;
  const team = await prisma.agent.findMany({ where: { companyId: conv.companyId, disabledAt: null, emailNotify: true } });
  const assigned = team.filter((a) => a.id === conv.assigneeId);
  const unread = (await listMessages(conv.id, { after: conv.agentReadSeq })).messages.filter((m) => m.from === "visitor" && m.kind === "MESSAGE");
  const who = conv.visitor?.name || conv.visitor?.email || "A visitor";
  for (const agent of assigned.length ? assigned : team) {
    await sendMail({
      to: agent.email,
      subject: `${who} is waiting for a reply`,
      lines: [
        `${who} wrote on ${conv.visitor?.site ?? "your site"}:`,
        ...unread.slice(-5).map((m) => m.body || `[${m.files.length} file(s)]`),
        ...(conv.visitor?.email ? [`Their email: ${conv.visitor.email}`] : []),
      ],
      action: { label: "Open the conversation", url: `${baseUrl()}/dashboard/inbox?c=${conv.uid}` },
    });
  }
}

/** Sends the visitor replies they haven't seen, if they left an email address. */
async function emailVisitor({ conversationId }: ConvRef) {
  const conv = await load(conversationId);
  if (!conv?.visitor?.email || !emailConfigured()) return;
  const since = Math.max(conv.visitorReadSeq, conv.emailedSeq);
  if (conv.lastAgentSeq <= since) return;
  const replies = (await listMessages(conv.id, { after: since })).messages.filter((m) => m.from === "agent" && m.kind === "MESSAGE");
  if (!replies.length) return;
  await sendMail({
    to: conv.visitor.email,
    subject: `${conv.company.name} replied to your message`,
    lines: [
      ...replies.map((m) => `${m.author ?? conv.company.name}: ${m.body || "[sent a file]"}`),
      `To answer, open the chat on ${conv.visitor.site} in the same browser.`,
    ],
    action: { label: "Go back to the chat", url: conv.visitor.pageUrl ?? `https://${conv.visitor.site}` },
  });
  await prisma.conversation.update({ where: { id: conv.id }, data: { emailedSeq: replies.at(-1)!.seq } });
}

async function webhook(ref: HookRef) {
  const [hook, conv] = await Promise.all([prisma.webhook.findUnique({ where: { id: ref.webhookId } }), load(ref.conversationId)]);
  // Deleted in the meantime: there is nothing left to tell anyone about.
  if (!hook?.enabled || !conv || conv.companyId !== hook.companyId) return;
  const message = ref.messageId
    ? await prisma.message.findUnique({ where: { id: ref.messageId }, include: { author: true } })
    : null;
  if (ref.messageId && !message) return;
  const data = {
    conversation: conversationDto(conv),
    message: message && {
      id: message.uid,
      from: message.senderType === "AGENT" ? "agent" : "visitor",
      author: message.author && agentName(message.author),
      body: message.content,
      at: message.createdAt.toISOString(),
    },
  };
  let status: string;
  try {
    const code = await deliver(hook, ref.deliveryId, ref.event, data);
    status = String(code);
    if (code < 200 || code >= 300) throw new Error(`Endpoint answered ${code}`);
  } catch (error) {
    status = (error as Error).message.slice(0, 200);
    throw error;
  } finally {
    await prisma.webhook.updateMany({ where: { id: hook.id }, data: { lastStatus: status!, lastAt: new Date() } });
  }
}

export const jobHandlers = { "email.team": emailTeam, "email.visitor": emailVisitor, webhook };

/** Deletes what is no longer needed, including chats past a company's retention period. */
export async function cleanUp(now = new Date()) {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.authToken.deleteMany({ where: { expiresAt: { lt: ago(7) } } });
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  await prisma.job.deleteMany({ where: { failedAt: { lt: ago(7) } } });
  await prisma.attachment.deleteMany({ where: { messageId: null, createdAt: { lt: ago(1) } } });
  const companies = await prisma.company.findMany({ where: { retentionDays: { not: null } }, select: { id: true, retentionDays: true } });
  for (const { id, retentionDays } of companies) {
    await prisma.$transaction((db) => deleteConversations(db, { companyId: id, lastMessageAt: { lt: ago(retentionDays!) } }));
  }
  await prisma.visitor.deleteMany({ where: { conversations: { none: {} }, lastSeenAt: { lt: ago(1) } } });
}

/** Runs queued jobs every few seconds and the clean-up hourly. Returns a stop function. */
export function startWorker(): () => Promise<void> {
  let stopped = false;
  let running: Promise<unknown> = Promise.resolve();
  let lastCleanUp = 0;
  const tick = async () => {
    try {
      await runDueJobs(jobHandlers as never);
      if (Date.now() - lastCleanUp > 3_600_000) {
        lastCleanUp = Date.now();
        await cleanUp();
      }
    } catch (error) {
      console.error("Background worker:", (error as Error).message);
    }
  };
  let timer: NodeJS.Timeout;
  const loop = () => {
    running = tick().finally(() => {
      if (!stopped) timer = setTimeout(loop, 3000);
    });
  };
  loop();
  return async () => {
    stopped = true;
    clearTimeout(timer!);
    await running;
  };
}
