"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import type { ConversationDto } from "@/lib/types";
import { api } from "@/ui/api";
import { Button, cx, inputClass, Load } from "@/ui/kit";
import { useLive, useMe } from "./live";
import { shortDate, visitorName } from "./format";

type Counts = { open: number; mine: number; unassigned: number; pending: number };
type Page = { conversations: ConversationDto[]; more: boolean; counts: Counts };

const VIEWS = [
  { id: "open", label: "Open", query: "status=OPEN", count: "open" },
  { id: "mine", label: "Mine", query: "status=OPEN&assignee=me", count: "mine" },
  { id: "unassigned", label: "Unassigned", query: "status=OPEN&assignee=none", count: "unassigned" },
  { id: "waiting", label: "Waiting", query: "status=PENDING", count: "pending" },
  { id: "closed", label: "Closed", query: "status=RESOLVED", count: null },
  { id: "all", label: "All", query: "", count: null },
] as const;

const EMPTY: Record<string, string> = {
  open: "No open chats. New ones appear here the moment someone writes.",
  mine: "Nothing is assigned to you right now.",
  unassigned: "Every open chat has someone on it.",
  waiting: "Nothing is waiting. Use this for chats where you need something before you can answer.",
  closed: "No closed chats yet.",
  all: "No chats yet.",
};

export function ConversationList({ selected }: { selected: string | null }) {
  const me = useMe();
  const { connected } = useLive();
  const [viewId, setViewId] = useState<string>("open");
  const [tag, setTag] = useState("");
  const [q, setQ] = useState("");
  const search = useDeferredValue(q.trim());
  const view = VIEWS.find((v) => v.id === viewId)!;

  const list = useInfiniteQuery({
    queryKey: ["conversations", viewId, tag, search],
    queryFn: ({ pageParam }) =>
      api<Page>(`conversations?${view.query}&tag=${encodeURIComponent(tag)}&q=${encodeURIComponent(search)}${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (page) => (page.more ? page.conversations.at(-1)!.lastAt : undefined),
    refetchInterval: connected ? false : 5000,
    placeholderData: (old) => old,
  });
  const tags = useQuery({ queryKey: ["tags"], queryFn: () => api<{ tags: { id: string; name: string }[] }>("tags") });
  const counts = list.data?.pages[0].counts;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid gap-2 border-b border-line p-3">
        <h1 className="sr-only">Inbox</h1>
        <label className="relative">
          <span className="sr-only">Search names, emails and messages</span>
          <Search size={17} aria-hidden="true" className="absolute top-3 left-3 text-muted" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className={cx(inputClass, "pl-9")} />
        </label>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === viewId}
              onClick={() => setViewId(v.id)}
              className={cx("rounded-md px-2 py-1 text-sm font-semibold", v.id === viewId ? "bg-brand text-on-brand" : "text-muted hover:bg-soft")}
            >
              {v.label}
              {v.count && counts ? <span className="ml-1 tabular-nums">{counts[v.count]}</span> : null}
            </button>
          ))}
        </div>
        {Boolean(tags.data?.tags.length) && (
          <select aria-label="Filter by tag" value={tag} onChange={(e) => setTag(e.target.value)} className={cx(inputClass, "py-1 text-sm")}>
            <option value="">All tags</option>
            {tags.data!.tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Load query={{ data: list.data, error: list.error, refetch: list.refetch }}>
          {(data) => {
            const rows = data.pages.flatMap((p) => p.conversations);
            if (!rows.length) {
              return (
                <div className="p-6 text-muted">
                  <p>{search || tag ? "Nothing matches that search." : EMPTY[viewId]}</p>
                  {!search && !me.company.installed && (
                    <p className="mt-3">The widget hasn&apos;t been seen on your site yet. <Link href="/dashboard/widget" className="font-semibold text-ink underline">Install it</Link></p>
                  )}
                </div>
              );
            }
            return (
              <ul>
                {rows.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/dashboard/inbox?c=${c.id}`}
                      aria-current={c.id === selected ? "true" : undefined}
                      className={cx("block border-b border-line px-4 py-3 -outline-offset-2", c.id === selected ? "bg-soft" : "hover:bg-soft/60")}
                    >
                      <span className="flex items-baseline gap-2">
                        {c.visitor?.online && <span className="size-2 shrink-0 self-center rounded-full bg-brand"><span className="sr-only">Online</span></span>}
                        <span className={cx("min-w-0 flex-1 truncate", c.unread ? "font-bold" : "font-medium")}>{visitorName(c.visitor)}</span>
                        <time dateTime={c.lastAt} className="shrink-0 text-xs text-muted">{shortDate(c.lastAt)}</time>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className={cx("min-w-0 flex-1 truncate text-sm", c.unread ? "text-ink" : "text-muted")}>
                          {c.lastFrom === "agent" && "Team: "}
                          {c.lastText}
                        </span>
                        {c.unread && <span className="shrink-0 rounded-full bg-lamp px-2 text-xs font-bold text-[#14231f]">New</span>}
                      </span>
                      {(c.tags.length > 0 || c.assignee) && (
                        <span className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted">
                          {c.assignee && <span>{c.assignee.id === me.id ? "You" : c.assignee.name}</span>}
                          {c.tags.map((t) => <span key={t.id}>#{t.name}</span>)}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            );
          }}
        </Load>
        {list.hasNextPage && (
          <div className="p-3 text-center">
            <Button variant="quiet" small busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Show more</Button>
          </div>
        )}
      </div>
    </div>
  );
}
