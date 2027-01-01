import { prisma } from "@/lib/prisma";
import { assertSameOrigin, publicRoute, readCookie, SESSION_COOKIE } from "@/lib/http";
import { sessionCookie } from "@/lib/accounts";
import { sha256 } from "@/lib/crypto";

export const POST = publicRoute(async (req) => {
  assertSameOrigin(req);
  const token = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie("", 0) } });
});
