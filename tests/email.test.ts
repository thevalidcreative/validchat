import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { runDueJobs } from "@/lib/jobs";
import { jobHandlers } from "@/server/worker";
import * as forgot from "@/app/api/auth/forgot/route";
import * as messages from "@/app/api/conversations/[id]/messages/route";
import * as read from "@/app/api/conversations/[id]/read/route";
import * as identify from "@/app/api/widget/identify/route";
import * as seen from "@/app/api/widget/seen/route";
import { as, bearer, call, HOST, say, shop, visit } from "./helpers";

/** A mail server that accepts everything and remembers it. */
const inbox: { to: string; text: string }[] = [];
const server = createServer((socket) => {
  let to = "";
  let data: string | null = null;
  let buffer = "";
  socket.write("220 test\r\n");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (let at; (at = buffer.indexOf("\r\n")) >= 0; ) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 2);
      if (data !== null) {
        if (line !== ".") data += line + "\n";
        else {
          inbox.push({ to, text: data.replace(/=\n/g, "").replace(/=3D/g, "=") });
          data = null;
          socket.write("250 ok\r\n");
        }
      } else if (/^RCPT TO/i.test(line)) {
        to = line.match(/<(.+)>/)![1];
        socket.write("250 ok\r\n");
      } else if (/^DATA/i.test(line)) {
        data = "";
        socket.write("354 go\r\n");
      } else if (/^QUIT/i.test(line)) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    }
  });
});

beforeAll(async () => {
  await new Promise<void>((r) => void server.listen(0, "127.0.0.1", r));
  vi.stubEnv("SMTP_URL", `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv("MAIL_FROM", "ValidChat <chat@test.example>");
});
beforeEach(async () => {
  inbox.length = 0;
  await prisma.job.deleteMany();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  server.close();
  await prisma.$disconnect();
});
const later = async () => {
  await prisma.job.updateMany({ data: { runAt: new Date(0) } });
  await runDueJobs(jobHandlers as never);
};

it("emails the team once about unread messages, and not about read ones", async () => {
  const { company, owner } = await shop();
  const { token } = await visit(company);
  const id = (await say(token, "Anyone there?")).data.conversation.id;
  await say(token, "Hello?");
  await later();
  expect(inbox).toHaveLength(1);
  expect(inbox[0].to).toBe(owner.email);
  expect(inbox[0].text).toMatch(/Anyone there\?[\s\S]*Hello\?/);
  await say(token, "Never mind");
  await call(read.POST, { json: { seq: 3 }, params: { id }, headers: as(owner) });
  await later();
  expect(inbox).toHaveLength(1);
});

it("emails a visitor only replies they haven't seen, and never notes", async () => {
  const { company, owner } = await shop();
  const { token } = await visit(company);
  await call(identify.POST, { json: { email: "pat@example.com" }, headers: bearer(token) });
  const id = (await say(token, "hi")).data.conversation.id;
  await prisma.job.deleteMany();
  const reply = (body: string, note = false) => call(messages.POST, { json: { clientId: randomUUID(), body, note }, params: { id }, headers: as(owner) });
  await reply("Seen already");
  await call(seen.POST, { json: { seq: 2, read: true }, headers: bearer(token) });
  await reply("Team only", true);
  await reply("We open at nine");
  await later();
  expect(inbox).toHaveLength(1);
  expect(inbox[0]).toMatchObject({ to: "pat@example.com" });
  expect(inbox[0].text).toContain("We open at nine");
  expect(inbox[0].text).not.toMatch(/Seen already|Team only/);
});

it("gives the same answer for known and unknown addresses on forgot password", async () => {
  const { owner } = await shop();
  const headers = { origin: `http://${HOST}` };
  const known = await call(forgot.POST, { json: { email: owner.email }, headers });
  const unknown = await call(forgot.POST, { json: { email: "nobody@test.example" }, headers });
  expect(known.data).toEqual(unknown.data);
  await vi.waitFor(() => expect(inbox.map((m) => m.to)).toEqual([owner.email]));
  expect(inbox[0].text).toContain("/reset?token=");
});
