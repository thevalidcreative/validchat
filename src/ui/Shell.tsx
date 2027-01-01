"use client";

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, BookOpen, Ellipsis, Inbox, LogOut, MessageSquareQuote, Palette, Settings, UserRound, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { ConversationDto, Me } from "@/lib/types";
import { LiveProvider, useLive, useMe } from "@/inbox/live";
import { api } from "./api";
import { cx, Switch, ToastProvider, useToast } from "./kit";
import { Logo } from "./Logo";
import { ThemePicker } from "./ThemePicker";

const NAV = [
  { href: "/dashboard/inbox", label: "Inbox", Icon: Inbox },
  { href: "/dashboard/replies", label: "Saved replies", Icon: MessageSquareQuote },
  { href: "/dashboard/articles", label: "Help articles", Icon: BookOpen },
  { href: "/dashboard/reports", label: "Reports", Icon: BarChart3 },
  { href: "/dashboard/widget", label: "Widget", Icon: Palette, admin: true },
  { href: "/dashboard/team", label: "Team", Icon: Users },
  { href: "/dashboard/settings", label: "Settings", Icon: Settings, admin: true },
];

export function Shell({ me, children }: { me: Me; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } }));
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <LiveProvider me={me}>
          <Frame>{children}</Frame>
        </LiveProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const me = useMe();
  const { connected } = useLive();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const items = NAV.filter((i) => !i.admin || me.role !== "AGENT");
  const unread = useQuery({
    queryKey: ["conversations", "unread-count"],
    queryFn: () => api<{ conversations: ConversationDto[] }>("conversations?status=OPEN"),
    select: (d) => d.conversations.filter((c) => c.unread).length,
    refetchInterval: connected ? false : 10_000,
  }).data;

  // The tab title shows waiting chats even when this tab is in the background.
  useEffect(() => {
    const clean = document.title.replace(/^\(\d+\) /, "");
    document.title = unread ? `(${unread}) ${clean}` : clean;
  }, [unread, path]);

  const link = ({ href, label, Icon }: (typeof NAV)[number], close?: () => void) => (
    <Link
      key={href}
      href={href}
      onClick={close}
      aria-current={path.startsWith(href) ? "page" : undefined}
      className={cx("flex items-center gap-3 rounded-lg px-3 py-2 font-semibold", path.startsWith(href) ? "bg-brand text-on-brand" : "hover:bg-soft")}
    >
      <Icon size={19} aria-hidden="true" />
      {label}
      {href.endsWith("inbox") && unread ? <span className="ml-auto rounded-full bg-lamp px-2 text-xs/5 font-bold text-[#14231f]">{unread}<span className="sr-only"> unread</span></span> : null}
    </Link>
  );

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <a href="#main" className="sr-only z-50 rounded bg-card p-3 focus:not-sr-only focus:absolute">Skip to content</a>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-card p-3 md:flex">
        <div className="px-2 pt-1 pb-4">
          <Logo />
          <p className="truncate text-sm text-muted">{me.company.name}</p>
        </div>
        <nav aria-label="Main" className="grid gap-0.5">{items.map((i) => link(i))}</nav>
        <div className="mt-auto"><Account /></div>
      </aside>
      <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none">{children}</main>
      <nav aria-label="Main" className="grid grid-cols-4 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] text-xs md:hidden">
        {items.slice(0, 3).map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined} className={cx("relative flex flex-col items-center gap-0.5 py-2 font-semibold", path.startsWith(href) ? "text-brand" : "text-muted")}>
            <Icon size={21} aria-hidden="true" /> {label}
            {href.endsWith("inbox") && unread ? <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-lamp px-1.5 font-bold text-[#14231f]">{unread}<span className="sr-only"> unread</span></span> : null}
          </Link>
        ))}
        <button type="button" aria-expanded={menu} onClick={() => setMenu(true)} className="flex flex-col items-center gap-0.5 py-2 font-semibold text-muted"><Ellipsis size={21} aria-hidden="true" /> More</button>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-card p-4 md:hidden" onKeyDown={(e) => e.key === "Escape" && setMenu(false)}>
          <div className="mb-3 flex items-center justify-between">
            <Logo />
            <button type="button" autoFocus aria-label="Close menu" onClick={() => setMenu(false)} className="rounded-lg p-2"><X /></button>
          </div>
          <nav aria-label="All pages" className="grid gap-1">{items.map((i) => link(i, () => setMenu(false)))}</nav>
          <Account close={() => setMenu(false)} />
        </div>
      )}
    </div>
  );
}

/** A full page load, so no customer data stays in memory for the next person. */
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
const leave = () => window.location.assign("/login");

function Account({ close }: { close?: () => void }) {
  const me = useMe();
  const queries = useQueryClient();
  const toast = useToast();
  return (
    <div className="mt-4 grid gap-3 border-t border-line px-2 pt-4">
      <Switch
        label="Available for chat"
        checked={!me.away}
        onChange={(on) => {
          queries.setQueryData<Me>(["me"], { ...me, away: !on });
          api("me", { method: "PATCH", json: { away: !on } }).catch((e: Error) => {
            toast(e.message, true);
            void queries.invalidateQueries({ queryKey: ["me"] });
          });
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <Link href="/dashboard/profile" onClick={close} className="flex min-w-0 items-center gap-2 rounded-lg py-1 font-semibold hover:underline">
          <UserRound size={18} aria-hidden="true" className="shrink-0" /> <span className="truncate">{me.name || me.email}</span>
        </Link>
        <button type="button" title="Log out" aria-label="Log out" className="rounded-lg p-2 hover:bg-soft" onClick={() => void api("auth/logout", { method: "POST" }).then(leave, (e: Error) => toast(e.message, true))}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
      <ThemePicker />
    </div>
  );
}
