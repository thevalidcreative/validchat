import type { z } from "zod";
import type { Agent, Company, Role, Visitor } from "@prisma/client";
import { prisma } from "./prisma";
import { sha256 } from "./crypto";
import { withinLimit } from "./rate-limit";
import { verifyVisitorToken } from "./visitor-auth";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export const SESSION_COOKIE = "vc_session";

export function readCookie(header: string | null | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return decodeURIComponent(part.slice(at + 1).trim());
  }
  return null;
}

/**
 * Caller address, used only for rate limits and never stored with a visitor.
 * server.ts overwrites x-vc-ip on every request, so it can be trusted there.
 */
export function clientIp(req: Request): string {
  return req.headers.get("x-vc-ip") || "unknown";
}

export async function limit(name: string, id: string, max: number, seconds: number) {
  if (!(await withinLimit(`${name}:${id}`, max, seconds))) {
    throw new ApiError(429, "Too many requests. Please wait a moment and try again.", "rate_limited");
  }
}

/** Cookie-authenticated writes must come from our own pages. */
export function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let ok = false;
  try {
    ok = Boolean(origin) && new URL(origin!).host === host;
  } catch {}
  if (!ok) throw new ApiError(403, "This request came from another site.", "bad_origin");
}

export type AgentContext = { agent: Agent; company: Company; companyId: number };

export async function agentFromCookie(cookieHeader: string | null | undefined): Promise<AgentContext | null> {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { agent: { include: { company: true } } },
  });
  if (!session || session.expiresAt < new Date() || session.agent.disabledAt) return null;
  const { company, ...agent } = session.agent;
  return { agent, company, companyId: company.id };
}

const RANK: Record<Role, number> = { AGENT: 0, ADMIN: 1, OWNER: 2 };
export const roleAtLeast = (role: Role, min: Role) => RANK[role] >= RANK[min];

type Params = Record<string, string>;
type Ctx = { params: Promise<Params> };
type Result = Response | object | void;

function respond(result: Result): Response {
  return result instanceof Response ? result : Response.json(result ?? { ok: true });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ error: error.message, code: error.code }, { status: error.status });
  }
  console.error(error);
  return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
}

/** Public route: turns thrown errors into JSON. */
export function publicRoute(handler: (req: Request, params: Params) => Promise<Result>) {
  return async (req: Request, ctx?: Ctx): Promise<Response> => {
    try {
      return respond(await handler(req, (await ctx?.params) ?? {}));
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** Dashboard route: needs a live session and, optionally, a minimum role. */
export function agentRoute(handler: (ctx: AgentContext & { req: Request; params: Params }) => Promise<Result>, min: Role = "AGENT") {
  return publicRoute(async (req, params) => {
    assertSameOrigin(req);
    const auth = await agentFromCookie(req.headers.get("cookie"));
    if (!auth) throw new ApiError(401, "Please log in again.", "unauthenticated");
    if (!roleAtLeast(auth.agent.role, min)) throw new ApiError(403, "Your role can't do this. Ask an admin.", "forbidden");
    return handler({ ...auth, req, params });
  });
}

/** Widget route: needs a short-lived visitor token whose site is still allowed. */
export function visitorRoute(handler: (ctx: { visitor: Visitor; company: Company; req: Request; params: Params }) => Promise<Result>) {
  return publicRoute(async (req, params) => {
    const auth = await verifyVisitorToken(req.headers.get("authorization")?.replace(/^Bearer /, ""));
    if (!auth) throw new ApiError(401, "This chat session has expired.", "token_expired");
    return handler({ ...auth, req, params });
  });
}

export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const json = await req.json().catch(() => {
    throw new ApiError(400, "The request body is not valid JSON.");
  });
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message, "invalid");
  }
  return parsed.data;
}
