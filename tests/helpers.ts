import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { randomToken, sha256 } from "@/lib/crypto";
import * as widgetMessages from "@/app/api/widget/messages/route";
import * as widgetSession from "@/app/api/widget/session/route";

export type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
export const HOST = "localhost:3000";
let ip = 0;

export async function shop(domains = ["shop.example"]) {
  const company = await prisma.company.create({ data: { uid: randomUUID(), name: "Test shop", domain: domains[0] ?? "", allowedDomains: domains, apiKey: randomUUID() } });
  return { company, owner: await member(company.id, "OWNER") };
}

export async function member(companyId: number, role: Role, data: { email?: string; password?: string } = {}) {
  const agent = await prisma.agent.create({ data: { uid: randomUUID(), name: `${role} person`, email: `${randomUUID()}@team.example`, password: "!", role, companyId, ...data } });
  const token = randomToken();
  await prisma.session.create({ data: { tokenHash: sha256(token), agentId: agent.id, expiresAt: new Date(Date.now() + 3_600_000) } });
  return { ...agent, cookie: `vc_session=${token}` };
}

type Options = { method?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string>; params?: Record<string, string>; query?: string };

export async function call(handler: unknown, { method, json, body, headers = {}, params = {}, query = "" }: Options = {}) {
  const payload = json !== undefined ? JSON.stringify(json) : body;
  const req = new Request(`http://${HOST}/api/test${query}`, {
    method: method ?? (payload !== undefined ? "POST" : "GET"),
    body: payload,
    headers: { host: HOST, "x-vc-ip": `test-${++ip}`, ...headers },
  });
  const res = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await res.clone().text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, res };
}

export const as = (agent: { cookie: string }) => ({ cookie: agent.cookie, origin: `http://${HOST}` });
export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

export async function visit(company: { apiKey: string }, site = "https://shop.example", resume?: string) {
  const r = await call(widgetSession.POST, { json: { resume }, query: `?key=${company.apiKey}`, headers: { origin: site } });
  return { ...r, token: r.data.token as string, resume: r.data.resume as string };
}

export const say = (token: string, body: string, extra: object = {}) =>
  call(widgetMessages.POST, { json: { clientId: randomUUID(), body, ...extra }, headers: bearer(token) });
