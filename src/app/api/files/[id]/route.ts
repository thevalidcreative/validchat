import { prisma } from "@/lib/prisma";
import { ApiError, publicRoute } from "@/lib/http";
import { validFileLink } from "@/lib/files";

/** Serves an attachment to anyone holding a valid signed link. */
export const GET = publicRoute(async (req, params) => {
  const q = new URL(req.url).searchParams;
  if (!validFileLink(params.id, q.get("e"), q.get("s"))) throw new ApiError(403, "This file link has expired. Reload the conversation.", "link_expired");
  const file = await prisma.attachment.findUnique({ where: { uid: params.id } });
  if (!file) throw new ApiError(404, "This file was deleted.", "not_found");
  const disposition = file.mime.startsWith("image/") ? "inline" : "attachment";
  return new Response(new Uint8Array(file.data), {
    headers: {
      "content-type": file.mime,
      "content-length": String(file.size),
      "content-disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/'/g, "%27")}`,
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=86400",
    },
  });
});
