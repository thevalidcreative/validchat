/**
 * Allowed-domain rules.
 *   example.com      matches example.com and www.example.com
 *   *.example.com    matches any subdomain, not example.com itself
 *   localhost        matches any port, for local testing
 *   example.com:8443 matches that port only
 */
const ENTRY = /^(\*\.)?(localhost|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}|(?:\d{1,3}\.){3}\d{1,3})(:\d{1,5})?$/;

/** Turns what a person types ("https://Shop.com/page") into a rule, or null. */
export function normalizeDomain(input: string): string | null {
  const value = input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "");
  return ENTRY.test(value) ? value : null;
}

/** Host (with any non-default port) of an http(s) Origin header, or null. */
export function originHost(origin: string | null | undefined): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.host.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function hostAllowed(host: string | null, rules: string[]): boolean {
  if (!host) return false;
  const [name, port] = host.split(":");
  return rules.some((rule) => {
    const [ruleName, rulePort] = rule.split(":");
    if (ruleName === "localhost") return name === "localhost" && (!rulePort || rulePort === port);
    if ((rulePort ?? "") !== (port ?? "")) return false;
    if (ruleName.startsWith("*.")) return name.endsWith(ruleName.slice(1)) && name.length > ruleName.length - 1;
    return name === ruleName || name === `www.${ruleName}`;
  });
}

/** The same rules as a CSP frame-ancestors value, so browsers enforce them too. */
export function frameAncestors(rules: string[]): string {
  const sources = rules.flatMap((rule) => {
    if (rule === "localhost") return ["http://localhost:*", "https://localhost:*"];
    const hosts = rule.startsWith("*.") || rule.startsWith("localhost") ? [rule] : [rule, `www.${rule}`];
    return hosts.flatMap((host) => [`https://${host}`, `http://${host}`]);
  });
  return sources.length ? sources.join(" ") : "'none'";
}
