import { randomUUID } from "node:crypto";
import type { Attachment } from "@prisma/client";
import { prisma } from "./prisma";
import { ApiError } from "./http";
import { appSecret } from "./env";
import { hmac, safeEqual } from "./crypto";
import type { FileDto } from "./types";

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 5;

const startsWith = (data: Buffer, ...bytes: number[]) => bytes.every((b, i) => data[i] === b);
const isText = (data: Buffer) => !data.subarray(0, 8192).includes(0);
const isZip = (data: Buffer) => startsWith(data, 0x50, 0x4b, 0x03, 0x04);

/** Allowed types, each with a check on the actual bytes. SVG and HTML are left out on purpose. */
const TYPES: Record<string, { mime: string; check: (data: Buffer) => boolean }> = {
  png: { mime: "image/png", check: (d) => startsWith(d, 0x89, 0x50, 0x4e, 0x47) },
  jpg: { mime: "image/jpeg", check: (d) => startsWith(d, 0xff, 0xd8, 0xff) },
  jpeg: { mime: "image/jpeg", check: (d) => startsWith(d, 0xff, 0xd8, 0xff) },
  gif: { mime: "image/gif", check: (d) => d.subarray(0, 4).toString("latin1") === "GIF8" },
  webp: { mime: "image/webp", check: (d) => d.subarray(0, 4).toString("latin1") === "RIFF" && d.subarray(8, 12).toString("latin1") === "WEBP" },
  pdf: { mime: "application/pdf", check: (d) => d.subarray(0, 5).toString("latin1") === "%PDF-" },
  txt: { mime: "text/plain", check: isText },
  csv: { mime: "text/csv", check: isText },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", check: isZip },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", check: isZip },
};

async function readCapped(req: Request): Promise<Buffer> {
  const tooBig = () => new ApiError(413, "Files can be up to 4 MB.", "file_too_large");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) throw tooBig();
  if (!req.body) throw new ApiError(400, "The file is empty.", "file_empty");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_FILE_BYTES) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  if (!size) throw new ApiError(400, "The file is empty.", "file_empty");
  return Buffer.concat(chunks);
}

/** Stores an upload. It stays unattached until a message claims it, and is cleaned up if none does. */
export async function storeUpload(req: Request, owner: { companyId: number; visitorId?: number; agentId?: number }): Promise<FileDto> {
  const raw = new URL(req.url).searchParams.get("name") ?? "";
  // Strip control characters and path separators from the name people will see.
  const name = raw.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/g, "").trim().slice(-120).replace(/^[\udc00-\udfff]/, "");
  const type = TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
  if (!type) throw new ApiError(415, "That file type isn't supported. Use an image, PDF, text, CSV, Word or Excel file.", "file_type");
  const data = await readCapped(req);
  if (!type.check(data)) throw new ApiError(415, "The file's contents don't match its type.", "file_type");
  const file = await prisma.attachment.create({
    data: { uid: randomUUID(), ...owner, name, mime: type.mime, size: data.length, data: new Uint8Array(data) },
    omit: { data: true },
  });
  return fileDto(file);
}

const sign = (uid: string, expires: number) => hmac(`file:${uid}:${expires}`, appSecret()).slice(0, 40);

/** Links are signed and last one to two days. Rounding to the day keeps them cacheable. */
export function fileDto(file: Omit<Attachment, "data">): FileDto {
  const expires = (Math.floor(Date.now() / 86_400_000) + 2) * 86_400;
  return { id: file.uid, name: file.name, mime: file.mime, size: file.size, url: `/api/files/${file.uid}?e=${expires}&s=${sign(file.uid, expires)}` };
}

export function validFileLink(uid: string, expires: string | null, signature: string | null): boolean {
  const e = Number(expires);
  return Boolean(signature) && e * 1000 > Date.now() && safeEqual(signature!, sign(uid, e));
}
