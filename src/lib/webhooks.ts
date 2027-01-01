import { lookup as dnsLookup } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import http from "node:http";
import https from "node:https";
import { hmac } from "./crypto";

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [["::", 128], ["::1", 128], ["64:ff9b::", 96], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const)
  blocked.addSubnet(net, prefix, "ipv6");

export function isPrivateAddress(address: string): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return isPrivateAddress(mapped[1]);
  const family = isIP(address);
  // Hex-form mapped addresses (::ffff:7f00:1) are refused outright.
  return !family || /^::ffff:/i.test(address) || blocked.check(address, family === 6 ? "ipv6" : "ipv4");
}

const allowPrivate = () => process.env.ALLOW_PRIVATE_WEBHOOKS === "true";

/** Returns why a URL can't be used, or null if it can. */
export function webhookUrlProblem(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return "Enter a full URL, starting with https://";
  }
  if (allowPrivate()) return /^https?:$/.test(url.protocol) ? null : "Use an http or https URL";
  if (url.protocol !== "https:") return "Use an https:// URL";
  if (url.username || url.password) return "Remove the username and password from the URL";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || (isIP(host) && isPrivateAddress(host))) return "That address is on a private network";
  return null;
}

/** Checks the address actually being connected to, so DNS can't be used to reach internal services. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (!allowPrivate() && addresses.some((a) => isPrivateAddress(a.address))) {
      return callback(new Error("The address resolves to a private network"), "", 0);
    }
    if (options.all) return callback(null, addresses as never);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** POSTs a signed payload. Redirects are not followed. Resolves to the HTTP status. */
export function deliver(hook: { url: string; secret: string }, deliveryId: string, event: string, data: unknown): Promise<number> {
  const problem = webhookUrlProblem(hook.url);
  if (problem) return Promise.reject(new Error(problem));
  const payload = JSON.stringify({ id: deliveryId, event, data });
  const timestamp = Math.floor(Date.now() / 1000);
  const url = new URL(hook.url);
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).request(
      url,
      {
        method: "POST",
        lookup: guardedLookup,
        signal: AbortSignal.timeout(10_000),
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(payload),
          "user-agent": "ValidChat-Webhook/1",
          "x-validchat-event": event,
          "x-validchat-delivery": deliveryId,
          "x-validchat-signature": `t=${timestamp},v1=${hmac(`${timestamp}.${payload}`, hook.secret)}`,
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on("error", reject);
    req.end(payload);
  });
}
