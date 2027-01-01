import { describe, expect, it, vi } from "vitest";
import { contrast, readableOn } from "@/lib/color";
import { frameAncestors, hostAllowed, normalizeDomain, originHost } from "@/lib/domains";
import { isOpen, nextOpening } from "@/lib/office-hours";
import { Outbox, PermanentError, type OutboxItem } from "@/lib/outbox";
import { linkify, parseArticle } from "@/lib/richtext";
import { officeHoursSchema, widgetConfigSchema } from "@/lib/settings";
import { isPrivateAddress, webhookUrlProblem } from "@/lib/webhooks";
import { duration, fillDays } from "@/admin/Reports";
import { pickLanguage, strings } from "@/widget/i18n";

describe("domains", () => {
  it("cleans up what people type", () => {
    expect(normalizeDomain(" https://Shop.Example/page?x=1 ")).toBe("shop.example");
    expect(normalizeDomain("*.shop.example")).toBe("*.shop.example");
    for (const bad of ["", "shop", "*", "*.com:x", "a b.com", "shop.example;script-src *", "-x.com"]) expect(normalizeDomain(bad)).toBeNull();
  });
  it("matches only listed hosts", () => {
    const rules = ["shop.example", "*.blog.example", "localhost", "dev.example:8443"];
    for (const ok of ["shop.example", "www.shop.example", "a.blog.example", "a.b.blog.example", "localhost:5173", "dev.example:8443"]) expect(hostAllowed(ok, rules), ok).toBe(true);
    for (const no of ["evilshop.example", "shop.example.evil.test", "api.shop.example", "blog.example", "shop.example:81", "dev.example", "localhost.evil.test"]) expect(hostAllowed(no, rules), no).toBe(false);
  });
  it("reads only http origins", () => {
    expect(originHost("https://shop.example")).toBe("shop.example");
    for (const bad of [null, "null", "file://", "chrome-extension://abc", "nonsense"]) expect(originHost(bad)).toBeNull();
  });
  it("frames nowhere when the list is empty", () => {
    expect(frameAncestors([])).toBe("'none'");
    expect(frameAncestors(["shop.example"])).toContain("https://shop.example");
  });
});

describe("office hours", () => {
  const hours = officeHoursSchema.parse({ enabled: true, timezone: "Europe/London" });
  it("follows the business's time zone through clock changes", () => {
    expect(isOpen(hours, new Date("2027-01-04T09:00:00Z"))).toBe(true);
    expect(isOpen(hours, new Date("2027-01-04T17:00:00Z"))).toBe(false);
    expect(isOpen(hours, new Date("2027-07-05T08:00:00Z"))).toBe(true); // Summer time.
    expect(isOpen(hours, new Date("2027-01-03T12:00:00Z"))).toBe(false); // Sunday.
  });
  it("finds the next opening, across a weekend and a clock change", () => {
    expect(nextOpening(hours, new Date("2027-01-08T18:00:00Z"))?.toISOString()).toBe("2027-01-11T09:00:00.000Z");
    expect(nextOpening(hours, new Date("2027-03-26T18:00:00Z"))?.toISOString()).toBe("2027-03-29T08:00:00.000Z");
    expect(nextOpening({ ...hours, days: hours.days.map((d) => ({ ...d, on: false })) })).toBeNull();
  });
  it("treats 00:00 as the end of the day and refuses backwards hours", () => {
    const late = { ...hours, timezone: "UTC", days: hours.days.map(() => ({ on: true, from: "18:00", to: "00:00" })) };
    expect(isOpen(late, new Date("2027-01-04T23:59:00Z"))).toBe(true);
    expect(isOpen(late, new Date("2027-01-05T00:00:00Z"))).toBe(false);
    expect(officeHoursSchema.safeParse({ days: hours.days.map(() => ({ on: true, from: "17:00", to: "09:00" })) }).success).toBe(false);
  });
});

describe("text formatting", () => {
  it("links web addresses and nothing else", () => {
    expect(linkify("See https://a.example/x_(y). Thanks")).toEqual([{ text: "See " }, { text: "https://a.example/x_(y)", href: "https://a.example/x_(y)" }, { text: ". Thanks" }]);
    expect(linkify("javascript:alert(1)")).toEqual([{ text: "javascript:alert(1)" }]);
  });
  it("keeps unsafe article links as plain text", () => {
    const hrefs = JSON.stringify(parseArticle("[x](javascript:alert(1)) [y](data:text/html,hi) <img src=x onerror=1> [ok](https://a.example)")).match(/"href":"[^"]+"/g);
    expect(hrefs).toEqual(['"href":"https://a.example"']);
  });
  it("parses headings, lists and paragraphs", () => {
    expect(parseArticle("# Hi\none\ntwo\n\n- a\n- **b**\n1. c").map((b) => b.type)).toEqual(["h", "p", "ul", "ol"]);
  });
});

describe("colours", () => {
  it("always picks readable text", () => {
    for (let i = 0; i < 4096; i += 7) {
      const hex = `#${i.toString(16).padStart(3, "0").replace(/./g, "$&$&")}`;
      expect(contrast(hex, readableOn(hex)), hex).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("widget settings", () => {
  it("refuses values that could escape into CSS or links", () => {
    expect(widgetConfigSchema.safeParse({ color: "red;}body{display:none" }).success).toBe(false);
    expect(widgetConfigSchema.safeParse({ privacyUrl: "javascript:alert(1)" }).success).toBe(false);
  });
  it("has every text in every language, with the same placeholders", () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    const en = strings("en");
    for (const lang of ["es", "fr", "de", "pt"] as const) {
      const other = strings(lang);
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(other[key], `${lang}.${key}`).toBeTruthy();
        expect(holes(other[key]), `${lang}.${key}`).toEqual(holes(en[key]));
      }
    }
    expect(pickLanguage("auto", ["pt-BR", "en"])).toBe("pt");
    expect(pickLanguage("auto", ["ja"])).toBe("en");
  });
});

describe("webhook addresses", () => {
  it("knows private networks", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "not-an-ip"]) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["93.184.216.34", "2606:2800:220:1::1"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
  it("refuses them in production settings", () => {
    vi.stubEnv("ALLOW_PRIVATE_WEBHOOKS", "");
    for (const url of ["http://a.example", "https://localhost/x", "https://127.0.0.1", "https://[::1]/", "https://u:p@a.example", "https://2130706433/", "ftp://a.example", "x"]) expect(webhookUrlProblem(url), url).toBeTruthy();
    expect(webhookUrlProblem("https://hooks.example.com/x")).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("reports", () => {
  it("fills quiet days and ends today in the viewer's zone", () => {
    const days = fillDays([{ day: "2027-01-01", count: 3 }], 7, "Pacific/Auckland", Date.parse("2027-01-01T12:00:00Z"));
    expect(days.at(-1)).toEqual({ day: "2027-01-02", count: 0 });
    expect(days.at(-2)).toEqual({ day: "2027-01-01", count: 3 });
    expect(days).toHaveLength(7);
  });
  it("writes durations people can read", () => {
    expect([null, 20, 300, 5400, 400_000].map(duration)).toEqual(["–", "20 s", "5 min", "1.5 h", "5 days"]);
  });
});

describe("outbox", () => {
  const item = (id: string): OutboxItem => ({ clientId: id, body: id, files: [], at: "" });
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  };
  it("keeps order through failures and never skips ahead", async () => {
    vi.useFakeTimers();
    const sent: string[] = [];
    let down = true;
    const box = new Outbox(async (i) => {
      if (down) throw new Error("offline");
      sent.push(i.clientId);
    }, () => {});
    for (const id of ["a", "b", "c"]) box.add(item(id));
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toEqual([]);
    down = false;
    await vi.advanceTimersByTimeAsync(16_000);
    expect(sent).toEqual(["a", "b", "c"]);
    expect(box.items).toEqual([]);
    vi.useRealTimers();
  });
  it("marks a refused message and carries on with the next", async () => {
    const sent: string[] = [];
    const box = new Outbox(async (i) => {
      if (i.clientId === "bad") throw new PermanentError("No");
      sent.push(i.clientId);
    }, () => {});
    box.add(item("bad"));
    box.add(item("ok"));
    await vi.waitFor(() => expect(sent).toEqual(["ok"]));
    expect(box.items).toMatchObject([{ clientId: "bad", failed: "No" }]);
  });
  it("survives a page reload", async () => {
    const store = memory();
    new Outbox(async () => Promise.reject(new Error("offline")), () => {}, { key: "k", store }).add(item("a"));
    const sent: string[] = [];
    const next = new Outbox(async (i) => void sent.push(i.clientId), () => {}, { key: "k", store });
    await next.flush();
    expect(sent).toEqual(["a"]);
    expect(store.getItem("k")).toBeNull();
  });
});
