import { PrismaClient } from "@prisma/client";

const store = globalThis as unknown as { __vcPrisma?: PrismaClient };

/** One client per process, shared by the Next.js bundle and the socket server. */
export const prisma = (store.__vcPrisma ??= new PrismaClient());

/** Makes % and _ in a search mean themselves. */
export const likeText = (text: string) => text.replace(/[\\%_]/g, "\\$&");
