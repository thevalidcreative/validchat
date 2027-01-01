import { readableOn } from "../lib/color";
import { launcherText } from "./launcher-text";
import type { FromFrame, Page, ToFrame } from "./protocol";

/**
 * The script customers paste into their site. It draws the button inside a
 * shadow root, so styles can't leak either way, and loads the chat itself only
 * when someone opens it or comes back to an earlier conversation.
 */
type Config = { color: string; position: "left" | "right"; offset: number; language: string; launcherLabel: string };

const script = document.currentScript as HTMLScriptElement | null;
const key = script?.dataset.key;
const w = window as unknown as { ValidChat?: { open(): void; close(): void } };

const ICON_OPEN = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>';
const ICON_CLOSE = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const css = (c: Config) => `
:host{all:initial}
*{box-sizing:border-box}
.launch{position:fixed;bottom:calc(${c.offset}px + env(safe-area-inset-bottom));${c.position}:20px;z-index:2147483647;display:flex;align-items:center;gap:10px;min-width:58px;height:58px;padding:0 16px;border:0;border-radius:18px;background:${c.color};color:${readableOn(c.color)};font:600 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.2),0 8px 24px rgba(0,0,0,.18);transition:transform .15s}
.launch:hover{transform:translateY(-2px)}
.launch:focus-visible{outline:3px solid ${c.color};outline-offset:3px;box-shadow:0 0 0 3px #fff}
.badge{position:absolute;top:-6px;${c.position === "right" ? "left" : "right"}:-6px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#c62828;color:#fff;font:700 12px/22px system-ui,sans-serif;text-align:center;border:2px solid #fff;box-sizing:content-box}
.panel{position:fixed;bottom:calc(${c.offset + 72}px + env(safe-area-inset-bottom));${c.position}:20px;z-index:2147483647;width:388px;height:640px;max-width:calc(100vw - 40px);max-height:calc(100vh - ${c.offset + 92}px);border:0;border-radius:18px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.12),0 20px 60px rgba(0,0,0,.25);color-scheme:normal}
[hidden]{display:none!important}
@media (max-width:480px){
.panel{inset:0;width:100vw;max-width:none;height:100vh;height:100dvh;max-height:none;border-radius:0}
.launch.open{display:none}
.launch .label{display:none}
}
@media (prefers-reduced-motion:reduce){.launch{transition:none}}`;

async function start(siteKey: string, base: string) {
  const storageKey = `validchat:${siteKey}`;
  let memory: string | null = null;
  const resume = {
    get: () => {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return memory;
      }
    },
    set: (value: string | null) => {
      memory = value;
      try {
        if (value) localStorage.setItem(storageKey, value);
        else localStorage.removeItem(storageKey);
      } catch {}
    },
  };
  const api = (path: string, init?: RequestInit) => fetch(`${base}/api/widget/${path}?key=${encodeURIComponent(siteKey)}`, { credentials: "omit", ...init });

  const res = await api("config");
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    console.warn(`[ValidChat] The chat is not shown: ${error}`);
    return;
  }
  const config: Config = await res.json();
  const text = launcherText(config.language, navigator.languages ?? []);
  const label = config.launcherLabel;

  const host = document.createElement("div");
  host.id = "validchat";
  const root = host.attachShadow({ mode: "open" });
  const style = new CSSStyleSheet();
  style.replaceSync(css(config)); // Works on sites whose CSP forbids inline styles.
  root.adoptedStyleSheets = [style];
  const button = document.createElement("button");
  button.type = "button";
  button.className = "launch";
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.hidden = true;
  root.append(button);
  document.body.append(host);

  let frame: HTMLIFrameElement | null = null;
  let open = false;
  let ready = false;
  let unread = 0;

  const page = (): Page => ({ url: location.origin + location.pathname, title: document.title });
  // Before the frame reports in, it may still be blank. "init" tells it everything.
  const send = (message: ToFrame) => ready && frame?.contentWindow?.postMessage(message, base);

  function draw() {
    button.innerHTML = open ? ICON_CLOSE : ICON_OPEN;
    if (label && !open) {
      const span = document.createElement("span");
      span.className = "label";
      span.textContent = label;
      button.append(span);
    }
    button.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? text.close : unread ? `${label || text.open} (${unread})` : label || text.open);
    badge.hidden = open || !unread;
    badge.textContent = unread > 9 ? "9+" : String(unread);
    button.append(badge);
  }

  async function token(): Promise<string | null> {
    try {
      const r = await api("session", { method: "POST", body: JSON.stringify({ resume: resume.get(), locale: navigator.language }) });
      if (!r.ok) return null;
      const session = await r.json();
      resume.set(session.resume);
      return session.token;
    } catch {
      return null;
    }
  }

  function load() {
    if (frame) return;
    frame = document.createElement("iframe");
    frame.className = "panel";
    frame.title = text.frame;
    frame.src = `${base}/widget/frame?key=${encodeURIComponent(siteKey)}`;
    frame.hidden = !open;
    root.append(frame);
  }

  function toggle(next: boolean) {
    if (open === next) return;
    open = next;
    load();
    frame!.hidden = !open;
    draw();
    send({ vc: 1, type: "visible", open, page: page() });
    if (open) frame!.focus();
    else button.focus();
  }

  window.addEventListener("message", async (event: MessageEvent<FromFrame>) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== base || event.data?.vc !== 1) return;
    const message = event.data;
    if (message.type === "ready") {
      ready = true;
      const t = await token();
      if (t) send({ vc: 1, type: "init", token: t, page: page(), open });
      else send({ vc: 1, type: "token", token: null });
    } else if (message.type === "token") send({ vc: 1, type: "token", token: await token() });
    else if (message.type === "close") toggle(false);
    else if (message.type === "erased") resume.set(null);
    else if (message.type === "unread") {
      unread = message.count;
      draw();
    }
  });
  button.addEventListener("click", () => toggle(!open));
  w.ValidChat = { open: () => toggle(true), close: () => toggle(false) };
  draw();

  // Someone with an earlier chat should see new replies without opening it.
  if (resume.get()) ("requestIdleCallback" in window ? requestIdleCallback : setTimeout)(load);
}

if (!script || !key) console.warn("[ValidChat] Add data-key to the script tag.");
else if (!w.ValidChat) {
  w.ValidChat = { open() {}, close() {} };
  const run = () => start(key, new URL(script.src).origin).catch((error) => console.warn("[ValidChat]", error));
  if (document.body) void run();
  else document.addEventListener("DOMContentLoaded", run);
}
