import { io, type Socket } from "socket.io-client";
import { Outbox, PermanentError, type OutboxItem } from "../../lib/outbox";
import type { WidgetConfig } from "../../lib/settings";
import type { Availability, FileDto, MessageDto, VisitorConversationDto } from "../../lib/types";
import type { FromFrame, Page, ToFrame } from "../protocol";

type ChatConfig = Pick<WidgetConfig, "color" | "title" | "greeting" | "awayMessage" | "askContact" | "requireConsent" | "privacyUrl" | "theme" | "language">;

export type State = {
  phase: "loading" | "ready" | "error" | "erased";
  preview: boolean;
  config: ChatConfig | null;
  availability: Availability;
  hasArticles: boolean;
  visitor: { name: string | null; email: string | null; consented: boolean };
  conversation: VisitorConversationDto | null;
  messages: MessageDto[];
  more: boolean;
  outbox: OutboxItem[];
  typing: { name: string } | null;
  connected: boolean;
  startNew: boolean;
};

type ServerState = Pick<State, "availability" | "hasArticles" | "visitor" | "conversation" | "messages" | "more"> & { config: ChatConfig };

export class ApiFailure extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

const POLL_MS = 5000;

/** Holds the chat's state and keeps it in step with the server. */
export class ChatClient {
  state: State = {
    phase: "loading",
    preview: new URLSearchParams(location.search).has("preview"),
    config: null,
    availability: { status: "away", opensAt: null },
    hasArticles: false,
    visitor: { name: null, email: null, consented: false },
    conversation: null,
    messages: [],
    more: false,
    outbox: [],
    typing: null,
    connected: false,
    startNew: false,
  };
  private listeners = new Set<() => void>();
  private token = "";
  private tokenWaiters: ((token: string | null) => void)[] = [];
  private socket?: Socket;
  private page: Page = { url: "", title: "" };
  private open = false;
  private reading = false;
  private seen = { seq: 0, read: 0 };
  private typingTimer?: ReturnType<typeof setTimeout>;
  private lastTyping = 0;
  private syncing?: Promise<void>;
  private outbox: Outbox;

  constructor() {
    const key = `vc-outbox:${new URLSearchParams(location.search).get("key")}`;
    let store: Storage | undefined;
    try {
      store = sessionStorage;
    } catch {}
    this.outbox = new Outbox(
      (item) => this.deliver(item),
      (outbox) => this.set({ outbox }),
      store && { key, store },
    );
    this.state.outbox = this.outbox.items;
    window.addEventListener("message", (event) => this.fromLoader(event));
    document.addEventListener("visibilitychange", () => this.markSeen());
    window.addEventListener("online", () => void this.sync().then(() => this.outbox.flush()));
    setInterval(() => {
      if (this.state.phase === "ready" && !this.state.preview && !this.state.connected && (this.open || document.visibilityState === "visible")) void this.sync();
    }, POLL_MS);
    this.post({ vc: 1, type: "ready" });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private post(message: FromFrame) {
    // The parent can only be an allowed site (frame-ancestors), and nothing private is sent.
    if (window.parent !== window) window.parent.postMessage(message, "*");
  }

  private fromLoader(event: MessageEvent<ToFrame>) {
    if (event.source !== window.parent || event.data?.vc !== 1) return;
    const message = event.data;
    if (message.type === "preview") {
      if (event.origin !== location.origin) return;
      const { config, name, closed } = message;
      this.set({ phase: "ready", config: { ...config, title: config.title || name }, availability: { status: closed ? "closed" : "online", opensAt: null } });
    } else if (message.type === "init") {
      this.token = message.token;
      this.page = message.page;
      this.open = message.open;
      void this.start();
    } else if (message.type === "token") {
      if (message.token) this.token = message.token;
      else if (this.state.phase === "loading") this.set({ phase: "error" });
      this.tokenWaiters.splice(0).forEach((resolve) => resolve(message.token));
    } else if (message.type === "visible") {
      this.open = message.open;
      this.page = message.page;
      if (this.open && this.state.phase === "ready") void this.sync();
      this.markSeen();
    }
  }

  /** Asks widget.js for a new token; only it can prove which site this is. */
  private renew(): Promise<string | null> {
    return new Promise((resolve) => {
      this.tokenWaiters.push(resolve);
      if (this.tokenWaiters.length === 1) this.post({ vc: 1, type: "token" });
    });
  }

  async api<T>(path: string, init: { method?: string; json?: unknown; file?: File } = {}, retried = false): Promise<T> {
    const res = await fetch(`/api/widget/${path}`, {
      method: init.method ?? (init.json || init.file ? "POST" : "GET"),
      headers: { authorization: `Bearer ${this.token}` },
      body: init.file ?? (init.json ? JSON.stringify(init.json) : undefined),
    });
    if (res.status === 401 && !retried && (await this.renew())) return this.api(path, init, true);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiFailure(res.status, data.error ?? `HTTP ${res.status}`, data.code);
    return data as T;
  }

  private async start() {
    await this.sync();
    if (this.state.phase !== "ready") return;
    void this.outbox.flush();
    if (this.socket) return;
    const socket = io("/widget", { transports: ["websocket", "polling"], auth: (cb) => cb({ token: this.token }) });
    this.socket = socket;
    socket.on("connect", () => {
      this.set({ connected: true });
      // Anything that happened while we were away is fetched here.
      void this.sync().then(() => this.outbox.flush());
    });
    socket.on("disconnect", (reason) => {
      this.set({ connected: false, typing: null });
      if (reason === "io server disconnect") void this.renew().then((t) => t && socket.connect());
    });
    socket.on("connect_error", (error) => {
      this.set({ connected: false });
      if (error.message === "token_expired") void this.renew().then((t) => t && setTimeout(() => socket.connect(), 1000));
    });
    socket.on("update", (u: { conversation: VisitorConversationDto; message?: MessageDto }) => this.receive(u));
    socket.on("availability", (availability: Availability) => this.set({ availability }));
    socket.on("typing", ({ name, on }: { name: string; on: boolean }) => this.showTyping(on ? { name } : null));
    socket.on("reload", () => void this.reset());
    socket.on("erased", () => this.erased());
  }

  /** Brings messages up to date. Concurrent calls share one request. */
  sync(): Promise<void> {
    return (this.syncing ??= this.fetchState().finally(() => (this.syncing = undefined)));
  }

  private async fetchState() {
    try {
      for (;;) {
        const known = this.state.conversation?.id;
        const after = this.state.messages.at(-1)?.seq;
        const res = await this.api<ServerState>(after ? `state?after=${after}` : "state");
        const { messages, more, conversation, ...rest } = res;
        if (after && conversation?.id !== known) {
          // A different conversation now: start from a clean list.
          this.set({ messages: [], conversation: null });
          continue;
        }
        this.set({ ...rest, conversation, phase: "ready" });
        this.merge(messages);
        if (!after) this.set({ more });
        else if (more) continue;
        break;
      }
      this.markSeen();
    } catch {
      if (this.state.phase === "loading") this.set({ phase: "error" });
    }
  }

  private merge(incoming: MessageDto[]) {
    for (const m of incoming) if (m.clientId) this.outbox.remove(m.clientId);
    const byId = new Map(this.state.messages.map((m) => [m.id, m]));
    for (const m of incoming) byId.set(m.id, m);
    this.set({ messages: [...byId.values()].sort((a, b) => a.seq - b.seq) });
  }

  private receive({ conversation, message }: { conversation: VisitorConversationDto; message?: MessageDto }) {
    const current = this.state.conversation;
    if (current && current.id !== conversation.id) {
      // News about an older chat only matters here if someone wrote in it.
      if (message) void this.sync();
      return;
    }
    const last = this.state.messages.at(-1)?.seq ?? 0;
    // Messages are numbered without gaps, so a jump means one was missed.
    const missed = message && message.seq > last + 1;
    this.set({ conversation, startNew: false });
    if (missed) void this.sync();
    else if (message) this.merge([message]);
    if (message?.from === "agent") this.showTyping(null);
    this.markSeen();
  }

  private showTyping(typing: State["typing"]) {
    clearTimeout(this.typingTimer);
    if (typing) this.typingTimer = setTimeout(() => this.set({ typing: null }), 6000);
    this.set({ typing });
  }

  typing(on: boolean) {
    const now = Date.now();
    if (on && now - this.lastTyping < 2500) return;
    if (!on && !this.lastTyping) return;
    this.lastTyping = on ? now : 0;
    this.socket?.volatile.emit("typing", { on });
  }

  setReading(reading: boolean) {
    this.reading = reading;
    this.markSeen();
  }

  /** Reports delivered and read marks, and the unread count for the button. */
  private markSeen() {
    const { conversation, messages, preview } = this.state;
    if (!conversation || preview) return;
    const last = messages.findLast((m) => m.from === "agent")?.seq ?? 0;
    const read = this.open && this.reading && document.visibilityState === "visible";
    const readUpTo = Math.max(conversation.visitorReadSeq, this.seen.read);
    const unread = read ? 0 : messages.filter((m) => m.from === "agent" && m.seq > readUpTo).length;
    this.post({ vc: 1, type: "unread", count: unread });
    if (!last || (read ? readUpTo >= last : this.seen.seq >= last || readUpTo >= last)) return;
    const before = this.seen;
    this.seen = { seq: last, read: read ? last : before.read };
    this.api("seen", { json: { seq: last, read } }).catch(() => (this.seen = before));
  }

  send(body: string, files: FileDto[]) {
    this.typing(false);
    this.outbox.add({
      clientId: crypto.randomUUID(),
      body,
      files: files.map((f) => f.id),
      fileNames: files.map((f) => f.name),
      at: new Date().toISOString(),
      extra: this.state.startNew ? { startNew: true } : {},
    });
  }

  private async deliver(item: OutboxItem) {
    try {
      const res = await this.api<{ message: MessageDto; conversation: VisitorConversationDto }>("messages", {
        json: { clientId: item.clientId, body: item.body, files: item.files, page: this.page, ...item.extra },
      });
      this.receive(res);
    } catch (error) {
      if (error instanceof ApiFailure && error.status < 500 && error.status !== 429 && error.status !== 401) {
        if (error.code === "contact_required" || error.code === "consent_required") void this.sync();
        throw new PermanentError(error.message);
      }
      throw error;
    }
  }

  retry = (clientId: string) => this.outbox.retry(clientId);
  discard = (clientId: string) => this.outbox.remove(clientId);

  async identify(input: { name?: string; email?: string; consent?: true }) {
    const { visitor } = await this.api<Pick<State, "visitor">>("identify", { json: input });
    this.set({ visitor });
  }

  async upload(file: File): Promise<FileDto> {
    return (await this.api<{ file: FileDto }>(`uploads?name=${encodeURIComponent(file.name)}`, { file })).file;
  }

  async loadOlder() {
    const first = this.state.messages[0]?.seq;
    if (!first) return;
    const { messages, more } = await this.api<Pick<State, "messages" | "more">>(`messages?before=${first}`);
    this.merge(messages);
    this.set({ more });
  }

  async rate(rating: number, comment?: string) {
    await this.api("rating", { json: { rating, comment } });
    if (this.state.conversation) this.set({ conversation: { ...this.state.conversation, rating } });
  }

  beginNew() {
    this.set({ startNew: true });
  }

  articles = (q: string) => this.api<{ articles: { id: string; title: string; body: string }[] }>(`articles?q=${encodeURIComponent(q)}`);

  async erase() {
    await this.api("me", { method: "DELETE" });
    this.erased();
  }
  private erased() {
    this.outbox.clear();
    this.socket?.disconnect();
    this.socket = undefined;
    this.post({ vc: 1, type: "erased" });
    this.post({ vc: 1, type: "unread", count: 0 });
    this.seen = { seq: 0, read: 0 };
    this.set({ phase: "erased", messages: [], conversation: null, more: false, visitor: { name: null, email: null, consented: false } });
  }

  /** Starts over with whatever the server has now. */
  async reset() {
    this.seen = { seq: 0, read: 0 };
    this.set({ phase: "loading", messages: [], conversation: null, more: false, startNew: false });
    if (!this.socket && !(await this.renew())) return this.set({ phase: "error" });
    await this.start();
  }

  close = () => this.post({ vc: 1, type: "close" });
}
