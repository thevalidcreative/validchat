import type { Server } from "socket.io";

const store = globalThis as unknown as { __vcIo?: Server };

export const setIo = (io: Server | undefined) => {
  store.__vcIo = io;
};

/**
 * Tells connected browsers that something changed. The database is the source
 * of truth: if nobody is connected, or there is no socket server at all,
 * clients pick the change up on their next catch-up request.
 */
export function toTeam(companyId: number, event: string, data: unknown) {
  store.__vcIo?.of("/agent").to(`company:${companyId}`).emit(event, data);
}
export function toVisitor(visitorId: number, event: string, data: unknown) {
  store.__vcIo?.of("/widget").to(`visitor:${visitorId}`).emit(event, data);
}
export function toCompanyVisitors(companyId: number, event: string, data: unknown) {
  store.__vcIo?.of("/widget").to(`company:${companyId}`).emit(event, data);
}
export function dropAgent(agentId: number) {
  store.__vcIo?.of("/agent").in(`agent:${agentId}`).disconnectSockets(true);
}
export function dropVisitors(companyId: number) {
  store.__vcIo?.of("/widget").in(`company:${companyId}`).disconnectSockets(true);
}
