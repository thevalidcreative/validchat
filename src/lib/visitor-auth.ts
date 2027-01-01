import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { Company, Visitor } from "@prisma/client";
import { prisma } from "./prisma";
import { appSecret } from "./env";
import { randomToken, sha256 } from "./crypto";
import { hostAllowed } from "./domains";

export const TOKEN_SECONDS = 60 * 60;
const RESUME_DAYS = 30;

type Claims = { kind: "widget"; sub: string; site: string; exp: number };

function sign(visitor: Visitor) {
  const claims = { kind: "widget", sub: visitor.uid, site: visitor.site };
  return jwt.sign(claims, appSecret(), { expiresIn: TOKEN_SECONDS, algorithm: "HS256" });
}

/**
 * Starts or resumes a visitor. `site` is the host from the browser's Origin
 * header. A resume key only works on the site it was issued to, and each use
 * extends it by 30 days.
 */
export async function openVisitorSession(company: Company, site: string, resume: string | undefined, locale?: string) {
  const resumeExpiresAt = new Date(Date.now() + RESUME_DAYS * 86_400_000);
  if (resume) {
    const found = await prisma.visitor.findUnique({ where: { resumeHash: sha256(resume) } });
    if (found && found.companyId === company.id && found.site === site && found.resumeExpiresAt > new Date()) {
      const visitor = await prisma.visitor.update({ where: { id: found.id }, data: { resumeExpiresAt, lastSeenAt: new Date() } });
      return { token: sign(visitor), resume, visitor };
    }
  }
  const key = randomToken();
  const visitor = await prisma.visitor.create({
    data: { uid: randomUUID(), companyId: company.id, resumeHash: sha256(key), resumeExpiresAt, site, locale: locale?.slice(0, 20) },
  });
  return { token: sign(visitor), resume: key, visitor };
}

/** Checks signature, expiry, and that the token's site is still on the company's allow list. */
export async function verifyVisitorToken(
  token: string | undefined | null,
): Promise<{ visitor: Visitor; company: Company; expiresAt: Date } | null> {
  if (!token) return null;
  let claims: Claims;
  try {
    claims = jwt.verify(token, appSecret(), { algorithms: ["HS256"] }) as Claims;
  } catch {
    return null;
  }
  if (claims.kind !== "widget") return null;
  const found = await prisma.visitor.findUnique({ where: { uid: claims.sub }, include: { company: true } });
  if (!found || found.site !== claims.site || !hostAllowed(claims.site, found.company.allowedDomains)) return null;
  const { company, ...visitor } = found;
  return { visitor, company, expiresAt: new Date(claims.exp * 1000) };
}
