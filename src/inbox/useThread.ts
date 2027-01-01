"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Outbox, PermanentError, type OutboxItem } from "@/lib/outbox";
import type { ConversationDto, FileDto, MessageDto } from "@/lib/types";
import { api, RequestError } from "@/ui/api";
import { useLive } from "./live";

type Page = { conversation: ConversationDto; messages: MessageDto[]; more: boolean };

const sessionStore = () => {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
};

/**
 * One open conversation: loads it, follows live updates, and catches up after
 * a dropped connection. Mount it with key={id}, so each conversation starts clean.
 */
export function useThread(id: string) {
  const live = useLive();
  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [typing, setTyping] = useState<{ name: string | null } | null>(null);
  const [outboxItems, setOutboxItems] = useState<OutboxItem[]>([]);
  const last = useRef(0);
  const syncing = useRef<Promise<void> | undefined>(undefined);
  const outbox = useRef<Outbox | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const merge = useCallback((incoming: MessageDto[]) => {
    for (const m of incoming) {
      last.current = Math.max(last.current, m.seq);
      if (m.clientId) outbox.current?.remove(m.clientId);
    }
    setMessages((old) => {
      const byId = new Map(old.map((m) => [m.id, m]));
      for (const m of incoming) byId.set(m.id, m);
      return [...byId.values()].sort((a, b) => a.seq - b.seq);
    });
  }, []);

  const sync = useCallback(
    () =>
      (syncing.current ??= (async () => {
        try {
          for (;;) {
            const after = last.current;
            const page = await api<Page>(`conversations/${id}/messages${after ? `?after=${after}` : ""}`);
            setConversation(page.conversation);
            merge(page.messages);
            setError(null);
            if (!after) setMore(page.more);
            else if (page.more) continue;
            return;
          }
        } catch (e) {
          if (e instanceof RequestError && e.status === 404) setDeleted(true);
          else setError(e as RequestError);
        } finally {
          syncing.current = undefined;
        }
      })()),
    [id, merge],
  );

  useEffect(() => {
    const store = sessionStore();
    const box = new Outbox(
      async (item) => {
        try {
          const res = await api<{ message: MessageDto; conversation: ConversationDto }>(`conversations/${id}/messages`, {
            json: { clientId: item.clientId, body: item.body, files: item.files, ...item.extra },
          });
          setConversation(res.conversation);
          if (res.message.seq > last.current + 1) void sync();
          else merge([res.message]);
        } catch (e) {
          const status = (e as RequestError).status;
          if (status >= 400 && status < 500 && status !== 429) throw new PermanentError((e as Error).message);
          throw e;
        }
      },
      setOutboxItems,
      store && { key: `vc-outbox:${id}`, store },
    );
    outbox.current = box;
    // Loading is the effect's whole purpose: it connects this view to the server.
    void sync().then(() => {
      setOutboxItems([...box.items]);
      void box.flush();
    });
    return () => void (outbox.current = null);
  }, [id, merge, sync]);

  useEffect(() => {
    const showTyping = (value: { name: string | null } | null) => {
      clearTimeout(typingTimer.current);
      if (value) typingTimer.current = setTimeout(() => setTyping(null), 6000);
      setTyping(value);
    };
    const off = [
      live.on("connected", () => void sync().then(() => outbox.current?.flush())),
      live.on("update", ({ conversation: c, message }) => {
        if (c.id !== id) return;
        setConversation(c);
        if (!message) return;
        // Numbered without gaps, so a jump means something was missed.
        if (message.seq > last.current + 1) void sync();
        else merge([message]);
        if (message.from === "visitor") showTyping(null);
      }),
      live.on("typing", (t) => t.conversation === id && showTyping(t.on ? { name: t.name } : null)),
      live.on("visitor", (v) => setConversation((c) => (c?.visitor?.id === v.id ? { ...c, visitor: v } : c))),
      live.on("deleted", ({ ids }) => ids.includes(id) && setDeleted(true)),
    ];
    return () => {
      clearTimeout(typingTimer.current);
      off.forEach((fn) => fn());
    };
  }, [id, live, merge, sync]);

  // Without sockets, ask every few seconds instead.
  useEffect(() => {
    if (live.connected) return;
    const timer = setInterval(() => void sync(), 5000);
    return () => clearInterval(timer);
  }, [live.connected, sync]);

  // Anything on screen in a focused window counts as read.
  const unreadSeq = conversation?.unread ? conversation.lastSeq : 0;
  useEffect(() => {
    if (!unreadSeq) return;
    const mark = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) void api(`conversations/${id}/read`, { json: { seq: unreadSeq } }).catch(() => {});
    };
    mark();
    window.addEventListener("focus", mark);
    return () => window.removeEventListener("focus", mark);
  }, [id, unreadSeq]);

  return {
    conversation,
    messages,
    more,
    error,
    deleted,
    typing,
    outbox: outboxItems,
    setConversation,
    reload: sync,
    send: (body: string, files: FileDto[], note: boolean) =>
      outbox.current?.add({
        clientId: crypto.randomUUID(),
        body,
        files: files.map((f) => f.id),
        fileNames: files.map((f) => f.name),
        at: new Date().toISOString(),
        extra: { note },
      }),
    retry: (clientId: string) => outbox.current?.retry(clientId),
    discard: (clientId: string) => outbox.current?.remove(clientId),
    loadOlder: async () => {
      const page = await api<Page>(`conversations/${id}/messages?before=${messages[0].seq}`);
      merge(page.messages);
      setMore(page.more);
    },
  };
}
