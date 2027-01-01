import { createServer } from "node:http";
import next from "next";
import { appSecret } from "./src/lib/env";
import { attachSockets } from "./src/server/sockets";
import { startWorker } from "./src/server/worker";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 3000);
const MAX_BODY = 5 * 1024 * 1024;

appSecret(); // Stop now, with a clear message, rather than at the first login.

/** With TRUST_PROXY=1 the last X-Forwarded-For entry is the one our own proxy added. */
function callerIp(header: string | string[] | undefined, socketIp: string | undefined): string {
  if (process.env.TRUST_PROXY === "1" && header) {
    const last = String(header).split(",").pop()?.trim();
    if (last) return last;
  }
  return socketIp ?? "unknown";
}

const app = next({ dev });
await app.prepare();
const handle = app.getRequestHandler();

const server = createServer((req, res) => {
  req.headers["x-vc-ip"] = callerIp(req.headers["x-forwarded-for"], req.socket.remoteAddress);
  if (process.env.TRUST_PROXY !== "1") delete req.headers["x-forwarded-host"];
  const chunked = req.headers["transfer-encoding"] !== undefined;
  if (chunked || Number(req.headers["content-length"] ?? 0) > MAX_BODY) {
    res.writeHead(chunked ? 411 : 413, { "content-type": "application/json", connection: "close" });
    return res.end(JSON.stringify({ error: chunked ? "Send a Content-Length header." : "That is too large." }));
  }
  void handle(req, res);
});

const stopSockets = await attachSockets(server);
const stopWorker = startWorker();
server.listen(port, () => console.log(`ValidChat is running on port ${port}`));

let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    setTimeout(() => process.exit(0), 10_000).unref();
    await stopWorker();
    await stopSockets();
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
