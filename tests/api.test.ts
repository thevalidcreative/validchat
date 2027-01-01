import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { runDueJobs } from "@/lib/jobs";
import { cleanUp, jobHandlers } from "@/server/worker";
import * as articles from "@/app/api/articles/route";
import * as article from "@/app/api/articles/[id]/route";
import * as login from "@/app/api/auth/login/route";
import * as logout from "@/app/api/auth/logout/route";
import * as invite from "@/app/api/auth/invite/route";
import * as reset from "@/app/api/auth/reset/route";
import * as signup from "@/app/api/auth/signup/route";
import * as conversations from "@/app/api/conversations/route";
import * as conversation from "@/app/api/conversations/[id]/route";
import * as messages from "@/app/api/conversations/[id]/messages/route";
import * as read from "@/app/api/conversations/[id]/read/route";
import * as suggest from "@/app/api/conversations/[id]/suggest/route";
import * as exporter from "@/app/api/export/route";
import * as files from "@/app/api/files/[id]/route";
import * as me from "@/app/api/me/route";
import * as reports from "@/app/api/reports/route";
import * as replies from "@/app/api/saved-replies/route";
import * as settings from "@/app/api/settings/route";
import * as tags from "@/app/api/tags/route";
import * as team from "@/app/api/team/route";
import * as teamMember from "@/app/api/team/[id]/route";
import * as invites from "@/app/api/team/invites/route";
import * as visitors from "@/app/api/visitors/[id]/route";
import * as webhooks from "@/app/api/webhooks/route";
import * as webhookOne from "@/app/api/webhooks/[id]/route";
import * as wArticles from "@/app/api/widget/articles/route";
import * as wConfig from "@/app/api/widget/config/route";
import * as wIdentify from "@/app/api/widget/identify/route";
import * as wMe from "@/app/api/widget/me/route";
import * as wMessages from "@/app/api/widget/messages/route";
import * as wRating from "@/app/api/widget/rating/route";
import * as wSeen from "@/app/api/widget/seen/route";
import * as wState from "@/app/api/widget/state/route";
import * as wUploads from "@/app/api/widget/uploads/route";
import { GET as frame } from "@/app/widget/frame/route";
import { as, bearer, call, HOST, member, say, shop, visit } from "./helpers";

afterAll(() => prisma.$disconnect());
const origin = { origin: `http://${HOST}` };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

describe("widget access", () => {
  it("only starts on listed domains, and says why", async () => {
    const { company } = await shop();
    const query = `?key=${company.apiKey}`;
    expect((await call(wConfig.GET, { query, headers: { origin: "https://shop.example" } })).status).toBe(200);
    const evil = await call(wConfig.GET, { query, headers: { origin: "https://evil.example" } });
    expect(evil).toMatchObject({ status: 403, data: { code: "domain_not_allowed" } });
    expect((await call(wConfig.GET, { query })).status).toBe(403);
    expect((await call(wConfig.GET, { query: "?key=nope", headers: { origin: "https://shop.example" } })).status).toBe(404);
    expect((await visit(company, "https://evil.example")).status).toBe(403);
  });

  it("tells browsers which sites may frame the chat", async () => {
    const { company } = await shop();
    const csp = (await frame(new Request(`http://${HOST}/widget/frame?key=${company.apiKey}`))).headers.get("content-security-policy");
    expect(csp).toContain("frame-ancestors https://shop.example http://shop.example https://www.shop.example");
    expect((await frame(new Request(`http://${HOST}/widget/frame?key=x`))).headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });

  it("refuses forged, expired and foreign tokens", async () => {
    const { company } = await shop();
    const { token } = await visit(company);
    const claims = jwt.decode(token) as Record<string, unknown>;
    expect((claims.exp as number) - (claims.iat as number)).toBe(3600);
    const state = (t: string) => call(wState.GET, { headers: bearer(t) }).then((r) => r.status);
    expect(await state(token)).toBe(200);
    const body = { kind: "widget", sub: claims.sub, site: claims.site };
    const secret = process.env.APP_SECRET!;
    expect(await state(jwt.sign(body, "another-secret"))).toBe(401);
    expect(await state(jwt.sign(body, "", { algorithm: "none" }))).toBe(401);
    expect(await state(jwt.sign(body, secret, { expiresIn: -5 }))).toBe(401);
    expect(await state(jwt.sign({ ...body, site: "other.example" }, secret, { expiresIn: 60 }))).toBe(401);
    expect(await state(jwt.sign({ ...body, kind: "file" }, secret, { expiresIn: 60 }))).toBe(401);
  });

  it("stops existing tokens as soon as a domain is removed", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    await call(settings.PATCH, { method: "PATCH", json: { allowedDomains: ["new.example"] }, headers: as(owner) });
    expect((await say(token, "hi")).status).toBe(401);
  });

  it("resumes the same visitor only on the same site and key", async () => {
    const { company } = await shop(["shop.example", "second.example"]);
    const other = await shop();
    const first = await visit(company);
    const sub = (t: string) => jwt.decode(t)!.sub;
    expect(sub((await visit(company, "https://shop.example", first.resume)).token)).toBe(sub(first.token));
    expect(sub((await visit(company, "https://second.example", first.resume)).token)).not.toBe(sub(first.token));
    expect(sub((await visit(other.company, "https://shop.example", first.resume)).token)).not.toBe(sub(first.token));
  });
});

describe("messages", () => {
  it("stores a repeated send once, and keeps one conversation", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const json = { clientId: randomUUID(), body: "Hello" };
    const sends = await Promise.all(Array.from({ length: 6 }, () => call(wMessages.POST, { json, headers: bearer(token) })));
    expect(sends.map((s) => s.status)).toEqual(Array(6).fill(200));
    expect(new Set(sends.map((s) => s.data.message.id)).size).toBe(1);
    const list = await call(conversations.GET, { headers: as(owner) });
    expect(list.data.conversations).toHaveLength(1);
    expect(list.data.conversations[0]).toMatchObject({ unread: true, lastText: "Hello", status: "OPEN" });
  });

  it("gives every message its own place when both sides write at once", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const id = (await say(token, "start")).data.conversation.id;
    await Promise.all(Array.from({ length: 24 }, (_, i) => (i % 2 ? say(token, `v${i}`, {}) : call(messages.POST, { json: { clientId: randomUUID(), body: `a${i}` }, params: { id }, headers: as(owner) }))).map((p) => p.then((r) => expect(r.status).toBe(200))));
    const all = (await call(messages.GET, { params: { id }, query: "?after=0", headers: as(owner) })).data.messages;
    expect(all.map((m: { seq: number }) => m.seq)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    const missed = (await call(messages.GET, { params: { id }, query: "?after=20", headers: as(owner) })).data.messages;
    expect(missed.map((m: { seq: number }) => m.seq)).toEqual([21, 22, 23, 24, 25]);
  });

  it("never shows notes or team events to the visitor", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const id = (await say(token, "hi")).data.conversation.id;
    await call(messages.POST, { json: { clientId: randomUUID(), body: "secret note", note: true }, params: { id }, headers: as(owner) });
    await call(conversation.PATCH, { method: "PATCH", json: { assignee: owner.uid }, params: { id }, headers: as(owner) });
    const state = await call(wState.GET, { headers: bearer(token) });
    expect(JSON.stringify(state.data)).not.toContain("secret note");
    expect(state.data.messages.map((m: { kind: string }) => m.kind)).toEqual(["MESSAGE"]);
    expect((await call(conversation.GET, { params: { id }, headers: as(owner) })).data.messages.map((m: { kind: string }) => m.kind)).toEqual(["MESSAGE", "NOTE", "EVENT"]);
  });

  it("assigns the first person to reply, tracks reading, and reopens closed chats", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const id = (await say(token, "hi")).data.conversation.id;
    const reply = await call(messages.POST, { json: { clientId: randomUUID(), body: "Hello" }, params: { id }, headers: as(owner) });
    expect(reply.data.conversation).toMatchObject({ assignee: { id: owner.uid }, unread: false, visitorReadSeq: 1 });
    await call(wSeen.POST, { json: { seq: 2, read: false }, headers: bearer(token) });
    await call(wSeen.POST, { json: { seq: 999, read: true }, headers: bearer(token) });
    await call(wSeen.POST, { json: { seq: 1, read: true }, headers: bearer(token) });
    const get = async () => (await call(conversation.GET, { params: { id }, headers: as(owner) })).data.conversation;
    expect(await get()).toMatchObject({ visitorReadSeq: 2, visitorDeliveredSeq: 2 });
    await call(conversation.PATCH, { method: "PATCH", json: { status: "RESOLVED" }, params: { id }, headers: as(owner) });
    await say(token, "one more thing");
    expect(await get()).toMatchObject({ status: "OPEN", unread: true });
    await call(read.POST, { json: { seq: 99 }, params: { id }, headers: as(owner) });
    expect((await get()).unread).toBe(false);
  });

  it("returns the visitor to an earlier chat when someone answers it", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const first = (await say(token, "one")).data.conversation.id;
    const second = (await say(token, "two", { startNew: true })).data.conversation.id;
    expect(second).not.toBe(first);
    await call(messages.POST, { json: { clientId: randomUUID(), body: "about one" }, params: { id: first }, headers: as(owner) });
    expect((await call(wState.GET, { headers: bearer(token) })).data.conversation.id).toBe(first);
    expect((await say(token, "thanks")).data.conversation.id).toBe(first);
  });

  it("limits how fast a visitor can write, and how much", async () => {
    const { company } = await shop();
    const { token } = await visit(company);
    expect((await say(token, "x".repeat(6000))).status).toBe(400);
    expect((await say(token, "   ")).status).toBe(400);
    const codes = [];
    for (let i = 0; i < 20; i++) codes.push((await say(token, `m${i}`)).status);
    expect(codes.filter((c) => c === 429).length).toBe(2); // The two refused ones counted too.
  });

  it("honours consent, required contact details and closed hours", async () => {
    const { company, owner } = await shop();
    const save = (json: object) => call(settings.PATCH, { method: "PATCH", json, headers: as(owner) });
    await save({ widget: { requireConsent: true, askContact: "required" } });
    const { token } = await visit(company);
    expect((await say(token, "hi")).data.code).toBe("consent_required");
    await call(wIdentify.POST, { json: { consent: true }, headers: bearer(token) });
    expect((await say(token, "hi")).data.code).toBe("contact_required");
    await call(wIdentify.POST, { json: { email: "pat@example.com" }, headers: bearer(token) });
    expect((await say(token, "hi")).status).toBe(200);

    const closed = { on: false, from: "09:00", to: "17:00" };
    await save({ widget: {}, officeHours: { enabled: true, timezone: "UTC", days: Array(7).fill(closed) } });
    const late = await visit(company);
    expect((await call(wState.GET, { headers: bearer(late.token) })).data.availability.status).toBe("closed");
    expect((await say(late.token, "hi")).data.code).toBe("contact_required");
  });

  it("strips query strings from the page address", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const id = (await say(token, "hi", { page: { url: "https://shop.example/cart?token=abc#x", title: "Cart" } })).data.conversation.id;
    expect((await call(conversation.GET, { params: { id }, headers: as(owner) })).data.conversation.visitor.pageUrl).toBe("https://shop.example/cart");
  });
});

describe("one business can't touch another's data", () => {
  it("answers 404 or changes nothing across accounts", async () => {
    const a = await shop();
    const b = await shop();
    const { token } = await visit(a.company);
    const id = (await say(token, "private")).data.conversation.id;
    const visitor = (await call(conversation.GET, { params: { id }, headers: as(a.owner) })).data.conversation.visitor.id;
    const art = (await call(articles.POST, { json: { title: "T", body: "", published: true }, headers: as(a.owner) })).data.id;
    const hook = (await call(webhooks.POST, { json: { url: "https://a.example", events: ["message.created"] }, headers: as(a.owner) })).data.id;
    const tag = (await call(tags.POST, { json: { name: "vip" }, headers: as(a.owner) })).data.tag.id;
    const bHeaders = as(b.owner);
    const statuses = await Promise.all([
      call(conversation.GET, { params: { id }, headers: bHeaders }),
      call(messages.GET, { params: { id }, headers: bHeaders }),
      call(messages.POST, { json: { clientId: randomUUID(), body: "x" }, params: { id }, headers: bHeaders }),
      call(conversation.PATCH, { method: "PATCH", json: { status: "RESOLVED" }, params: { id }, headers: bHeaders }),
      call(conversation.DELETE, { method: "DELETE", params: { id }, headers: bHeaders }),
      call(visitors.PATCH, { method: "PATCH", json: { name: "x", email: "" }, params: { id: visitor }, headers: bHeaders }),
      call(visitors.DELETE, { method: "DELETE", params: { id: visitor }, headers: bHeaders }),
      call(article.PATCH, { method: "PATCH", json: { title: "x", body: "", published: true }, params: { id: art }, headers: bHeaders }),
      call(webhookOne.PATCH, { method: "PATCH", json: { url: "https://b.example", events: ["message.created"] }, params: { id: hook }, headers: bHeaders }),
      call(teamMember.DELETE, { method: "DELETE", params: { id: a.owner.uid }, headers: bHeaders }),
    ]);
    expect(statuses.map((s) => s.status)).toEqual(Array(10).fill(404));
    await call(article.DELETE, { method: "DELETE", params: { id: art }, headers: bHeaders });
    expect(await prisma.article.count({ where: { uid: art } })).toBe(1);

    const bVisit = await visit(b.company);
    const bConv = (await say(bVisit.token, "mine")).data.conversation.id;
    expect((await call(conversation.PATCH, { method: "PATCH", json: { assignee: a.owner.uid }, params: { id: bConv }, headers: bHeaders })).status).toBe(400);
    expect((await call(conversation.PATCH, { method: "PATCH", json: { tags: [tag] }, params: { id: bConv }, headers: bHeaders })).data.conversation.tags).toEqual([]);
    expect((await call(conversations.GET, { query: "?q=private", headers: bHeaders })).data.conversations).toEqual([]);
    expect((await call(exporter.GET, { headers: bHeaders })).data).not.toContain("private");
    expect((await call(wArticles.GET, { headers: bearer(bVisit.token) })).data.articles).toEqual([]);
  });

  it("keeps one visitor's files away from another", async () => {
    const { company } = await shop();
    const [one, two] = [await visit(company), await visit(company)];
    const file = (await call(wUploads.POST, { body: PNG, query: "?name=a.png", headers: bearer(one.token) })).data.file;
    expect((await say(two.token, "", { files: [file.id] })).data.code).toBe("file_missing");
    expect((await say(one.token, "", { files: [file.id] })).status).toBe(200);
  });
});

describe("accounts and roles", () => {
  const password = "a long password";
  const make = async (email = `${randomUUID()}@x.example`) => ({ email, r: await call(signup.POST, { json: { name: "Ann", company: "Ann's", domain: "https://ann.example/", email, password }, headers: origin }) });

  it("signs up, logs in, logs out", async () => {
    const { email, r } = await make();
    const cookie = r.res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^vc_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+$/);
    const headers = { ...origin, cookie: cookie.split(";")[0] };
    expect((await call(me.GET, { headers })).data).toMatchObject({ email, role: "OWNER" });
    expect((await call(settings.GET, { headers })).data.allowedDomains).toEqual(["ann.example"]);
    expect((await make(email)).r.status).toBe(409);
    expect((await call(login.POST, { json: { email: email.toUpperCase(), password }, headers: origin })).status).toBe(200);
    expect((await call(login.POST, { json: { email, password: "wrong" }, headers: origin })).status).toBe(401);
    await call(logout.POST, { method: "POST", headers });
    expect((await call(me.GET, { headers })).status).toBe(401);
  });

  it("slows down password guessing for one account", async () => {
    const { email } = await make();
    const codes = [];
    for (let i = 0; i < 12; i++) codes.push((await call(login.POST, { json: { email, password: "wrong" }, headers: origin })).status);
    expect(codes).toContain(429);
  });

  it("can be closed to new businesses", async () => {
    vi.stubEnv("SIGNUP_MODE", "closed");
    expect((await make()).r.status).toBe(403);
    vi.unstubAllEnvs();
  });

  it("refuses writes sent from another site", async () => {
    const { owner } = await shop();
    for (const headers of <Record<string, string>[]>[{ cookie: owner.cookie }, { cookie: owner.cookie, origin: "https://evil.example" }, { cookie: owner.cookie, origin: "null" }]) {
      expect((await call(tags.POST, { json: { name: "x" }, headers })).data.code).toBe("bad_origin");
    }
  });

  it("keeps agents out of admin work and admins below the owner", async () => {
    const { company, owner } = await shop();
    const admin = await member(company.id, "ADMIN");
    const agent = await member(company.id, "AGENT");
    const denied = await Promise.all([
      call(settings.PATCH, { method: "PATCH", json: { name: "Mine now" }, headers: as(agent) }),
      call(exporter.GET, { headers: as(agent) }),
      call(webhooks.GET, { headers: as(agent) }),
      call(invites.POST, { json: { email: "x@x.example", role: "AGENT" }, headers: as(agent) }),
      call(teamMember.DELETE, { method: "DELETE", params: { id: agent.uid }, headers: as(agent) }),
      call(invites.POST, { json: { email: "x@x.example", role: "ADMIN" }, headers: as(admin) }),
      call(teamMember.PATCH, { method: "PATCH", json: { role: "ADMIN" }, params: { id: agent.uid }, headers: as(admin) }),
      call(teamMember.DELETE, { method: "DELETE", params: { id: owner.uid }, headers: as(admin) }),
      call(teamMember.POST, { method: "POST", params: { id: owner.uid }, headers: as(admin) }),
    ]);
    expect(denied.map((d) => d.status)).toEqual(Array(9).fill(403));
    expect((await call(team.GET, { headers: as(agent) })).data.invites).toEqual([]);
  });

  it("invites once, then removes access at once", async () => {
    const { company, owner } = await shop();
    const email = `${randomUUID()}@new.example`;
    const { url } = (await call(invites.POST, { json: { email, role: "AGENT" }, headers: as(owner) })).data;
    const json = { token: new URL(url).searchParams.get("token"), name: "New", password };
    const joined = await call(invite.POST, { json, headers: origin });
    expect(joined.status).toBe(200);
    expect((await call(invite.POST, { json, headers: origin })).status).toBe(410);
    const headers = { ...origin, cookie: joined.res.headers.get("set-cookie")!.split(";")[0] };
    const mine = (await call(me.GET, { headers })).data;
    expect(mine).toMatchObject({ email, role: "AGENT", company: { key: company.apiKey } });
    await call(teamMember.DELETE, { method: "DELETE", params: { id: mine.id }, headers: as(owner) });
    expect((await call(me.GET, { headers })).status).toBe(401);
    expect((await call(login.POST, { json: { email, password }, headers: origin })).status).toBe(401);
    expect((await call(invites.POST, { json: { email, role: "AGENT" }, headers: as(owner) })).status).toBe(200);
  });

  it("resets a password with a link that works once and ends old sessions", async () => {
    const { company, owner } = await shop();
    const agent = await member(company.id, "AGENT");
    const { url } = (await call(teamMember.POST, { method: "POST", params: { id: agent.uid }, headers: as(owner) })).data;
    const json = { token: new URL(url).searchParams.get("token"), password: "brand new password" };
    expect((await call(reset.POST, { json, headers: origin })).status).toBe(200);
    expect((await call(reset.POST, { json, headers: origin })).status).toBe(410);
    expect((await call(me.GET, { headers: as(agent) })).status).toBe(401);
    expect((await call(login.POST, { json: { email: agent.email, password: json.password }, headers: origin })).status).toBe(200);
  });

  it("needs the current password to change email or password", async () => {
    const { owner } = await shop();
    expect((await call(me.PATCH, { method: "PATCH", json: { email: "new@x.example" }, headers: as(owner) })).data.code).toBe("bad_password");
    expect((await call(me.PATCH, { method: "PATCH", json: { newPassword: password }, headers: as(owner) })).data.code).toBe("bad_password");
  });
});

describe("files", () => {
  it("accepts what it says and refuses the rest", async () => {
    const { company } = await shop();
    const { token } = await visit(company);
    const up = (name: string, body: BodyInit) => call(wUploads.POST, { body, query: `?name=${encodeURIComponent(name)}`, headers: bearer(token) });
    const ok = await up("../../photo.png", PNG);
    expect(ok.data.file).toMatchObject({ name: "....photo.png", mime: "image/png", size: PNG.length });
    expect((await up("page.html", "<script>")).status).toBe(415);
    expect((await up("logo.svg", "<svg/>")).status).toBe(415);
    expect((await up("fake.png", "<script>alert(1)</script>")).status).toBe(415);
    expect((await up("empty.txt", "")).status).toBe(400);
    expect((await up("big.txt", "x".repeat(4 * 1024 * 1024 + 1))).status).toBe(413);

    const link = new URL(ok.data.file.url, `http://${HOST}`);
    const get = (query: string) => call(files.GET, { params: { id: ok.data.file.id }, query });
    const good = await get(link.search);
    expect(good.status).toBe(200);
    expect(good.res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(good.res.headers.get("content-security-policy")).toContain("sandbox");
    expect((await get("")).status).toBe(403);
    expect((await get(link.search.replace(/e=\d+/, "e=9999999999"))).status).toBe(403);
  });
});

describe("saved replies, reports, export and AI", () => {
  it("keeps shortcuts unique per business", async () => {
    const { owner } = await shop();
    const add = (shortcut: string) => call(replies.POST, { json: { shortcut, body: "x" }, headers: as(owner) });
    expect((await add("/Hours")).status).toBe(200);
    expect((await add("hours")).status).toBe(409);
    expect((await add("two words")).status).toBe(400);
  });

  it("finds published articles by every word, and no drafts", async () => {
    const { company, owner } = await shop();
    const add = (title: string, body: string, published: boolean) => call(articles.POST, { json: { title, body, published }, headers: as(owner) });
    await add("Delivery", "Two days to most places", true);
    await add("Delivery secrets", "Two days", false);
    const { token } = await visit(company);
    const find = async (q: string) => (await call(wArticles.GET, { query: `?q=${encodeURIComponent(q)}`, headers: bearer(token) })).data.articles.length;
    expect(await find("")).toBe(1);
    expect(await find("DAYS delivery")).toBe(1);
    expect(await find("delivery banana")).toBe(0);
    expect(await find("%")).toBe(0);
  });

  it("reports totals, ratings and replies", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    const id = (await say(token, "hi")).data.conversation.id;
    await call(messages.POST, { json: { clientId: randomUUID(), body: "Hello" }, params: { id }, headers: as(owner) });
    expect((await call(wRating.POST, { json: { rating: 6 }, headers: bearer(token) })).status).toBe(400);
    await call(wRating.POST, { json: { rating: 4, comment: "Nice" }, headers: bearer(token) });
    await say((await visit(company)).token, "anyone?");
    const r = (await call(reports.GET, { query: "?days=7&tz=Europe/Paris", headers: as(owner) })).data;
    expect(r.totals).toMatchObject({ conversations: 2, unanswered: 1 });
    expect(r.ratings).toEqual([{ rating: 4, count: 1 }]);
    expect(r.agents).toEqual([{ name: "OWNER person", replies: 1, conversations: 1 }]);
    expect(r.daily.reduce((n: number, d: { count: number }) => n + d.count, 0)).toBe(2);
    expect((await call(reports.GET, { query: "?tz='; DROP TABLE x", headers: as(owner) })).status).toBe(200);
  });

  it("exports safely for spreadsheets", async () => {
    const { company, owner } = await shop();
    const { token } = await visit(company);
    await say(token, '=HYPERLINK("http://evil","x")');
    const csv = (await call(exporter.GET, { headers: as(owner) })).data as string;
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"",""x"")"`);
    const json = await call(exporter.GET, { query: "?format=json", headers: as(owner) });
    expect(json.data).toMatchObject({ status: "OPEN", messages: [{ from: "visitor", message: '=HYPERLINK("http://evil","x")' }] });
  });

  it("keeps AI suggestions off without a key", async () => {
    const { company, owner } = await shop();
    await prisma.company.update({ where: { id: company.id }, data: { aiEnabled: true } });
    const id = (await say((await visit(company)).token, "hi")).data.conversation.id;
    expect((await call(suggest.POST, { method: "POST", params: { id }, headers: as(owner) })).data.code).toBe("ai_off");
  });

  it("asks the AI service for a draft and returns it without sending", async () => {
    const seen: { headers: Record<string, unknown>; body: string }[] = [];
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d)).on("end", () => {
        seen.push({ headers: req.headers, body });
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: " Two days. " }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }));
      });
    }).listen(0);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    const { company, owner } = await shop();
    await prisma.company.update({ where: { id: company.id }, data: { aiEnabled: true } });
    const { token } = await visit(company);
    await call(wIdentify.POST, { json: { email: "pat@private.example" }, headers: bearer(token) });
    const id = (await say(token, "How long is delivery?")).data.conversation.id;
    await call(messages.POST, { json: { clientId: randomUUID(), body: "internal note", note: true }, params: { id }, headers: as(owner) });
    const r = await call(suggest.POST, { method: "POST", params: { id }, headers: as(owner) });
    server.close();
    vi.unstubAllEnvs();
    expect(r.data).toEqual({ suggestion: "Two days." });
    expect(seen[0].body).toContain("How long is delivery?");
    expect(seen[0].body).not.toMatch(/internal note|pat@private/);
    expect((await call(wState.GET, { headers: bearer(token) })).data.messages).toHaveLength(1);
  });
});

describe("webhooks", () => {
  const got: { headers: Record<string, string>; body: string }[] = [];
  let status = 200;
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      got.push({ headers: req.headers as Record<string, string>, body });
      res.statusCode = status;
      res.end();
    });
  });
  beforeAll(() => new Promise<void>((r) => void server.listen(0, "127.0.0.1", r)));
  afterAll(() => void server.close());

  it("signs deliveries and retries failures with the same id", async () => {
    await prisma.job.deleteMany();
    const { company, owner } = await shop();
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;
    const { id } = (await call(webhooks.POST, { json: { url, events: ["message.created"] }, headers: as(owner) })).data;
    const { secret } = (await call(webhooks.GET, { headers: as(owner) })).data.webhooks[0];
    status = 500;
    await say((await visit(company)).token, "ping me");
    await runDueJobs(jobHandlers as never);
    status = 200;
    await prisma.job.updateMany({ data: { runAt: new Date(0) } });
    await runDueJobs(jobHandlers as never);
    expect(got).toHaveLength(2);
    expect(got[1].headers["x-validchat-delivery"]).toBe(got[0].headers["x-validchat-delivery"]);
    const [, t, v1] = got[1].headers["x-validchat-signature"].match(/^t=(\d+),v1=(\w+)$/)!;
    expect(v1).toBe(createHmac("sha256", secret).update(`${t}.${got[1].body}`).digest("hex"));
    expect(JSON.parse(got[1].body)).toMatchObject({ event: "message.created", data: { message: { body: "ping me", from: "visitor" } } });
    expect(await prisma.job.count()).toBe(0);
    expect((await call(webhookOne.POST, { method: "POST", params: { id }, headers: as(owner) })).data).toEqual({ ok: true, status: "200" });
  });
});

describe("privacy", () => {
  it("lets a visitor erase everything", async () => {
    const { company } = await shop();
    const { token } = await visit(company);
    const file = (await call(wUploads.POST, { body: PNG, query: "?name=a.png", headers: bearer(token) })).data.file;
    await say(token, "secret", { files: [file.id] });
    expect((await call(wMe.DELETE, { method: "DELETE", headers: bearer(token) })).status).toBe(200);
    const where = { companyId: company.id };
    expect(await Promise.all([prisma.conversation.count({ where }), prisma.visitor.count({ where }), prisma.attachment.count({ where }), prisma.message.count({ where: { conversation: where } })])).toEqual([0, 0, 0, 0]);
    expect((await say(token, "again")).status).toBe(401);
  });

  it("deletes chats past the chosen age and nothing else", async () => {
    const { company } = await shop();
    const keep = await shop();
    const old = new Date(Date.now() - 40 * 86_400_000);
    for (const c of [company, company, keep.company]) await say((await visit(c)).token, "hi");
    const first = await prisma.conversation.findFirstOrThrow({ where: { companyId: company.id } });
    await prisma.conversation.updateMany({ where: { OR: [{ id: first.id }, { companyId: keep.company.id }] }, data: { lastMessageAt: old } });
    await prisma.company.update({ where: { id: company.id }, data: { retentionDays: 30 } });
    await cleanUp();
    expect(await prisma.conversation.count({ where: { companyId: company.id } })).toBe(1);
    expect(await prisma.conversation.count({ where: { companyId: keep.company.id } })).toBe(1);
  });
});
