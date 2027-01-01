import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { attachSockets } from "@/server/sockets";
import * as conversation from "@/app/api/conversations/[id]/route";
import * as messages from "@/app/api/conversations/[id]/messages/route";
import * as settings from "@/app/api/settings/route";
import { as, call, say, shop, visit } from "./helpers";

const clients: Socket[] = [];
const url = (s: Server) => `http://localhost:${(s.address() as AddressInfo).port}`;
function connect(server: Server, path: string, opts: object): Promise<Socket> {
  const socket = io(url(server) + path, { transports: ["websocket"], forceNew: true, reconnection: false, ...opts });
  clients.push(socket);
  return new Promise((resolve, reject) => socket.once("connect", () => resolve(socket)).once("connect_error", reject));
}
const next = <T = Record<string, unknown>>(s: Socket, event: string, match: (d: T) => boolean = () => true) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No "${event}"`)), 5000);
    s.on(event, (d: T) => match(d) && (clearTimeout(timer), resolve(d)));
  });

async function start() {
  const server = createServer();
  const stop = await attachSockets(server);
  await new Promise<void>((r) => void server.listen(0, r));
  return { server, stop: async () => (await stop(), void server.close()) };
}

describe.each([["one server", ""], ["two servers sharing PostgreSQL", "postgres"]])("live updates on %s", (_, adapter) => {
  let a: Awaited<ReturnType<typeof start>>;
  let b: typeof a;
  beforeAll(async () => {
    vi.stubEnv("REALTIME_ADAPTER", adapter);
    a = await start();
    // Route handlers run in this process and use the newest server, so everything below crosses over.
    b = adapter ? await start() : a;
  });
  afterAll(async () => {
    clients.forEach((c) => c.disconnect());
    await new Promise((r) => setTimeout(r, 300));
    await a.stop();
    if (b !== a) await b.stop();
    vi.unstubAllEnvs();
  });

  it("carries messages, typing and read marks both ways", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const id = (await say(token, "first")).data.conversation.id;
    const agent = await connect(a.server, "/agent", { extraHeaders: { cookie: owner.cookie } });
    const visitor = await connect(b.server, "/widget", { auth: { token } });

    const arrives = next<{ message?: { body: string } }>(agent, "update", (d) => d.message?.body === "second");
    await say(token, "second");
    await arrives;

    const typing = next(visitor, "typing");
    agent.emit("typing", { conversation: id, on: true });
    expect(await typing).toEqual({ name: "OWNER person", on: true });
    const back = next(agent, "typing");
    visitor.emit("typing", { on: true });
    expect(await back).toMatchObject({ conversation: id, on: true });

    const reply = next<{ message?: { body: string } }>(visitor, "update", (d) => d.message?.body === "answer");
    await call(messages.POST, { json: { clientId: randomUUID(), body: "answer" }, params: { id }, headers: as(owner) });
    await reply;

    const spy = vi.fn();
    visitor.on("update", spy);
    await call(messages.POST, { json: { clientId: randomUUID(), body: "only us", note: true }, params: { id }, headers: as(owner) });
    await new Promise((r) => setTimeout(r, 400));
    expect(JSON.stringify(spy.mock.calls)).not.toContain("only us");

    const closed = next<{ conversation: { resolved: boolean } }>(visitor, "update", (d) => d.conversation.resolved);
    await call(conversation.PATCH, { method: "PATCH", json: { status: "RESOLVED" }, params: { id }, headers: as(owner) });
    expect(await closed).not.toHaveProperty("message"); // The team's event text stays with the team.
  });

  it("keeps businesses apart and turns strangers away", async () => {
    const one = await shop();
    const two = await shop();
    const spy = vi.fn();
    const outsider = await connect(a.server, "/agent", { extraHeaders: { cookie: two.owner.cookie } });
    outsider.on("update", spy);
    outsider.on("typing", spy);
    const { token } = await visit(one.company);
    await say(token, "private");
    await new Promise((r) => setTimeout(r, 300));
    expect(spy).not.toHaveBeenCalled();
    await expect(connect(a.server, "/agent", {})).rejects.toThrow("unauthenticated");
    await expect(connect(a.server, "/agent", { extraHeaders: { cookie: one.owner.cookie, origin: "https://evil.example" } })).rejects.toThrow("unauthenticated");
    await expect(connect(a.server, "/widget", { auth: { token: "x" } })).rejects.toThrow("token_expired");
  });

  it("disconnects visitors when their site is taken off the list", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const visitor = await connect(a.server, "/widget", { auth: { token } });
    const gone = new Promise((r) => visitor.once("disconnect", r));
    await call(settings.PATCH, { method: "PATCH", json: { allowedDomains: [] }, headers: as(owner) });
    expect(await gone).toBe("io server disconnect");
  });
});

afterAll(() => prisma.$disconnect());
