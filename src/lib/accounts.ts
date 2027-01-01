import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Agent } from "@prisma/client";
import { prisma } from "./prisma";
import { randomToken, sha256 } from "./crypto";
import { ApiError, SESSION_COOKIE } from "./http";
import { baseUrl } from "./env";

const SESSION_DAYS = 14;

export const emailField = z.email("Enter a valid email address").max(200).transform((e) => e.toLowerCase());
// bcrypt reads at most 72 bytes, so longer input would be silently ignored.
export const passwordField = z
  .string()
  .min(10, "Use at least 10 characters")
  .refine((p) => Buffer.byteLength(p) <= 72, "Use at most 72 characters");
export const nameField = z.string().trim().min(1, "Enter a name").max(80);

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZBpQ0ZlQFZ1nYqVv0uVbq8Y4m5cJmW";
export const checkPassword = (password: string, agent: Agent | null) => bcrypt.compare(password, agent?.password ?? DUMMY_HASH);

/** An empty value with no age logs the browser out. */
export const sessionCookie = (token: string, maxAge: number) =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${baseUrl().startsWith("https://") ? "; Secure" : ""}`;

/** Logs the agent in and returns the response carrying the cookie. */
export async function startSession(agentId: number): Promise<Response> {
  const token = randomToken();
  await prisma.session.create({
    data: { tokenHash: sha256(token), agentId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) },
  });
  return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie(token, SESSION_DAYS * 86_400) } });
}

/** Creates a single-use link. Only its hash is stored. */
export async function createLink(input: { kind: "invite" | "reset"; email: string; companyId: number; role?: Agent["role"]; agentId?: number; hours: number }) {
  const token = randomToken();
  const { hours, ...data } = input;
  const row = await prisma.authToken.create({
    data: { ...data, uid: randomUUID(), tokenHash: sha256(token), expiresAt: new Date(Date.now() + hours * 3_600_000) },
  });
  return { id: row.uid, url: `${baseUrl()}/${input.kind === "invite" ? "invite" : "reset"}?token=${token}` };
}

export async function findLink(kind: "invite" | "reset", token: string) {
  const row = await prisma.authToken.findUnique({ where: { tokenHash: sha256(token) }, include: { company: true } });
  if (!row || row.kind !== kind || row.usedAt || row.expiresAt < new Date()) {
    throw new ApiError(410, "This link has expired or was already used. Ask for a new one.", "link_expired");
  }
  return row;
}

/** Marks a link used. Fails if another request got there first. */
export async function consumeLink(id: number) {
  const { count } = await prisma.authToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  if (!count) throw new ApiError(410, "This link was already used.", "link_expired");
}
