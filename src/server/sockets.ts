import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { createAdapter } from "@socket.io/postgres-adapter";
import pg from "pg";
import { prisma } from "../lib/prisma";
import { agentFromCookie } from "../lib/http";
import { originHost } from "../lib/domains";
import { verifyVisitorToken } from "../lib/visitor-auth";
import { setIo, toCompanyVisitors, toTeam } from "../lib/realtime";
import { availability } from "../lib/presence";
import { agentName, visitorDto } from "../lib/chat";

const HEARTBEAT_MS = 30_000;

/** Ignores a socket that sends far more events than the apps ever do. */
function throttled(socket: Socket): boolean {
  const now = Date.now();
  if (now - (socket.data.windowStart ?? 0) > 10_000) Object.assign(socket.data, { windowStart: now, events: 0 });
  return ++socket.data.events > 40;
}

export async function announceAvailability(companyId: number) {
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return;
  const agents = await prisma.agent.findMany({ where: { companyId, disabledAt: null }, select: { uid: true, lastSeenAt: true, away: true } });
  toCompanyVisitors(companyId, "availability", await availability(company));
  toTeam(companyId, "team", agents.length);
}

/**
 * Sockets carry only live signals: new data, typing and presence. Messages are
 * sent over HTTP, so a dropped connection can never lose one.
 */
export async function attachSockets(server: HttpServer): Promise<() => Promise<void>> {
  const io = new Server(server, { serveClient: false, maxHttpBufferSize: 10_000, pingInterval: 20_000, pingTimeout: 20_000 });
  let pool: pg.Pool | undefined;
  if (process.env.REALTIME_ADAPTER === "postgres") {
    // LISTEN needs a direct connection, not a transaction pooler.
    pool = new pg.Pool({ connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL, max: 4 });
    pool.on("error", (error) => console.error("Realtime adapter:", error.message));
    await pool.query("CREATE TABLE IF NOT EXISTS socket_io_attachments (id bigserial UNIQUE, created_at timestamptz DEFAULT NOW(), payload bytea)");
    io.adapter(createAdapter(pool));
  }

  const agents = io.of("/agent");
  agents.use(async (socket, next) => {
    // Browsers always send Origin on a WebSocket; refuse pages on other hosts.
    const { origin, host, cookie } = socket.handshake.headers;
    const forwarded = process.env.TRUST_PROXY === "1" ? socket.handshake.headers["x-forwarded-host"] : undefined;
    const sameSite = !origin || originHost(origin) === (forwarded ?? host);
    const auth = sameSite && (await agentFromCookie(cookie).catch(() => null));
    if (!auth) return next(new Error("unauthenticated"));
    Object.assign(socket.data, { agentId: auth.agent.id, companyId: auth.companyId, name: agentName(auth.agent), visitors: new Map() });
    next();
  });
  agents.on("connection", (socket) => {
    const { agentId, companyId, name } = socket.data;
    socket.join([`company:${companyId}`, `agent:${agentId}`]);
    const beat = () => prisma.agent.updateMany({ where: { id: agentId }, data: { lastSeenAt: new Date() } }).catch(() => {});
    void beat().then(() => announceAvailability(companyId)).catch(() => {});
    const timer = setInterval(beat, HEARTBEAT_MS);

    socket.on("typing", async (msg: { conversation?: unknown; on?: unknown }) => {
      if (throttled(socket) || typeof msg?.conversation !== "string") return;
      const known: Map<string, number | null> = socket.data.visitors;
      if (!known.has(msg.conversation)) {
        if (known.size > 500) known.clear();
        const conv = await prisma.conversation
          .findFirst({ where: { uid: msg.conversation, companyId }, select: { visitorId: true } })
          .catch(() => null);
        known.set(msg.conversation, conv?.visitorId ?? null);
      }
      const visitorId = known.get(msg.conversation);
      if (!visitorId) return;
      io.of("/widget").to(`visitor:${visitorId}`).emit("typing", { name, on: msg.on === true });
      socket.to(`company:${companyId}`).emit("typing", { conversation: msg.conversation, name, on: msg.on === true });
    });

    socket.on("disconnect", async () => {
      clearInterval(timer);
      const others = await agents.in(`agent:${agentId}`).fetchSockets().catch(() => [null]);
      if (others.length) return;
      await prisma.agent.updateMany({ where: { id: agentId }, data: { lastSeenAt: new Date(Date.now() - 600_000) } }).catch(() => {});
      await announceAvailability(companyId).catch(() => {});
    });
  });

  const widget = io.of("/widget");
  widget.use(async (socket, next) => {
    const auth = await verifyVisitorToken(socket.handshake.auth?.token).catch(() => null);
    if (!auth) return next(new Error("token_expired"));
    Object.assign(socket.data, { visitorId: auth.visitor.id, companyId: auth.company.id, expiresAt: auth.expiresAt.getTime() });
    next();
  });
  widget.on("connection", async (socket) => {
    const { visitorId, companyId, expiresAt } = socket.data;
    socket.join([`company:${companyId}`, `visitor:${visitorId}`]);
    const present = async (on: boolean) => {
      // A few minutes back reads as "offline" at once rather than after a timeout.
      const lastSeenAt = new Date(Date.now() - (on ? 0 : 120_000));
      const visitor = await prisma.visitor.update({ where: { id: visitorId }, data: { lastSeenAt } }).catch(() => null);
      if (visitor) toTeam(companyId, "visitor", visitorDto(visitor));
    };
    const timer = setInterval(() => void present(true), HEARTBEAT_MS);
    // The client reconnects with a fresh token, which re-checks the domain.
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, expiresAt - Date.now()));

    socket.on("typing", async (msg: { on?: unknown }) => {
      if (throttled(socket)) return;
      const conv = await prisma.conversation
        .findFirst({ where: { visitorId }, orderBy: { id: "desc" }, select: { uid: true } })
        .catch(() => null);
      if (conv) toTeam(companyId, "typing", { conversation: conv.uid, name: null, on: msg?.on === true });
    });
    socket.on("disconnect", async () => {
      clearInterval(timer);
      clearTimeout(expiry);
      const others = await widget.in(`visitor:${visitorId}`).fetchSockets().catch(() => [null]);
      if (!others.length) await present(false);
    });
    await present(true);
  });

  setIo(io);
  return async () => {
    setIo(undefined);
    await io.close();
    await pool?.end();
  };
}
