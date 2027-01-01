"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import type { ConversationDto, Me, MessageDto, VisitorDto } from "@/lib/types";
import { api } from "@/ui/api";

export type LiveEvents = {
  update: { conversation: ConversationDto; message?: MessageDto };
  typing: { conversation: string; name: string | null; on: boolean };
  visitor: VisitorDto;
  deleted: { ids: string[] };
  connected: undefined;
};
type Handler<K extends keyof LiveEvents> = (data: LiveEvents[K]) => void;

type Live = {
  connected: boolean;
  on: <K extends keyof LiveEvents>(event: K, handler: Handler<K>) => () => void;
  typing: (conversation: string, on: boolean) => void;
};

const LiveContext = createContext<Live | null>(null);
export const useLive = () => useContext(LiveContext)!;

const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext)!;

/** Per-browser choice, since it's about this device. */
export const soundOn = () => {
  try {
    return localStorage.getItem("vc-sound") !== "off";
  } catch {
    return true;
  }
};

let audio: AudioContext | undefined;
function chime() {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    for (const [i, hz] of [660, 880].entries()) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, t + i * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.14, t + i * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.13 + 0.3);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + i * 0.13);
      osc.stop(t + i * 0.13 + 0.32);
    }
  } catch {}
}

function notify({ conversation, message }: LiveEvents["update"], me: Me, open: (href: string) => void) {
  if (!message || message.from !== "visitor" || message.kind !== "MESSAGE") return;
  if (conversation.assignee && conversation.assignee.id !== me.id) return;
  const watching = document.visibilityState === "visible" && document.hasFocus() && new URLSearchParams(location.search).get("c") === conversation.id;
  if (watching) return;
  if (soundOn()) chime();
  if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.hasFocus()) return;
  try {
    const n = new Notification(conversation.visitor?.name || conversation.visitor?.email || "New message", {
      body: message.body || message.files.map((f) => f.name).join(", "),
      tag: conversation.id,
    });
    n.onclick = () => {
      window.focus();
      open(`/dashboard/inbox?c=${conversation.id}`);
    };
  } catch {} // Some mobile browsers only allow notifications from a service worker.
}

export function LiveProvider({ me: initial, children }: { me: Me; children: ReactNode }) {
  const queries = useQueryClient();
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  // Also works as the presence heartbeat when sockets are unavailable.
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("me"), initialData: initial, refetchInterval: 45_000, refetchIntervalInBackground: true });
  const socket = useRef<Socket | null>(null);
  const handlers = useRef(new Map<string, Set<(data: never) => void>>());
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);

  useEffect(() => {
    const fire = (event: string, data: unknown) => handlers.current.get(event)?.forEach((h) => h(data as never));
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Several events close together lead to one refetch of the list.
    const refreshList = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void queries.invalidateQueries({ queryKey: ["conversations"] });
      }, 300);
    };
    const s = io("/agent", { transports: ["websocket", "polling"] });
    socket.current = s;
    s.on("connect", () => {
      setConnected(true);
      refreshList();
      fire("connected", undefined);
    });
    s.on("disconnect", (reason) => {
      setConnected(false);
      // The server ended it, perhaps because access was removed. Asking who we are finds out.
      if (reason === "io server disconnect") void api("me").then(() => s.connect(), () => {});
    });
    s.on("connect_error", () => setConnected(false));
    s.on("update", (data: LiveEvents["update"]) => {
      refreshList();
      notify(data, meRef.current, (href) => router.push(href));
      fire("update", data);
    });
    s.on("deleted", (data) => (refreshList(), fire("deleted", data)));
    s.on("visitor", (data) => (refreshList(), fire("visitor", data)));
    s.on("typing", (data) => fire("typing", data));
    s.on("team", () => void queries.invalidateQueries({ queryKey: ["team"] }));
    return () => {
      clearTimeout(timer);
      s.disconnect();
    };
  }, [queries, router]);

  const live = useMemo<Live>(
    () => ({
      connected,
      on: (event, handler) => {
        const set = handlers.current.get(event) ?? new Set();
        handlers.current.set(event, set);
        set.add(handler as never);
        return () => void set.delete(handler as never);
      },
      typing: (conversation, on) => void socket.current?.volatile.emit("typing", { conversation, on }),
    }),
    [connected],
  );

  return (
    <MeContext.Provider value={me}>
      <LiveContext.Provider value={live}>{children}</LiveContext.Provider>
    </MeContext.Provider>
  );
}
