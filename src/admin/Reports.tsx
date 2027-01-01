"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { api } from "@/ui/api";
import { cx, Empty, Load, PageHeader } from "@/ui/kit";
import { Page } from "./Page";

type Report = {
  days: number;
  totals: { conversations: number; resolved: number; unanswered: number; medianFirstReply: number | null };
  daily: { day: string; count: number }[];
  ratings: { rating: number; count: number }[];
  agents: { name: string; replies: number; conversations: number }[];
};

export function duration(seconds: number | null): string {
  if (seconds === null) return "–";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 172_800) return `${Math.round(seconds / 360) / 10} h`;
  return `${Math.round(seconds / 86_400)} days`;
}

export function Reports() {
  const [days, setDays] = useState(30);
  const tz = useSyncExternalStore(() => () => {}, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "UTC");
  const query = useQuery({
    queryKey: ["reports", days, tz],
    queryFn: () => api<Report>(`reports?days=${days}&tz=${encodeURIComponent(tz)}`),
    placeholderData: keepPreviousData,
  });
  return (
    <Page>
      <PageHeader title="Reports" actions={
        <div role="group" aria-label="Period" className="flex rounded-lg border border-field p-0.5">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={cx("min-h-9 rounded-md px-3 font-semibold", days === d ? "bg-brand text-on-brand" : "hover:bg-soft")}>{d} days</button>
          ))}
        </div>
      } />
      <Load query={query}>
        {(r) => {
          if (!r.totals.conversations && !r.ratings.length && !r.agents.length) return <Empty title={`No chats in the last ${r.days} days`}>Once visitors start writing, you&apos;ll see how many chats you get and how fast your team answers.</Empty>;
          const rated = r.ratings.reduce((n, x) => n + x.count, 0);
          const average = rated ? r.ratings.reduce((n, x) => n + x.rating * x.count, 0) / rated : null;
          return (
            <div className={cx("grid gap-10 transition-opacity", query.isPlaceholderData && "opacity-60")}>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
                {[
                  ["Chats started", r.totals.conversations.toLocaleString()],
                  ["Typical first reply", duration(r.totals.medianFirstReply)],
                  ["Never answered", r.totals.unanswered.toLocaleString()],
                  ["Average rating", average === null ? "–" : `${average.toFixed(1)} / 5`],
                ].map(([label, value]) => (
                  <div key={label} className="border-t-4 border-brand pt-3">
                    <dt className="text-sm text-muted">{label}</dt>
                    <dd className="font-display text-3xl font-bold">{value}</dd>
                  </div>
                ))}
              </dl>
              <Daily data={r.daily} days={r.days} tz={tz} />
              <div className="grid gap-10 lg:grid-cols-2">
                <Ratings ratings={r.ratings} total={rated} />
                <section>
                  <h2 className="text-xl">Replies by person</h2>
                  {r.agents.length ? (
                    <table className="mt-3 w-full text-left">
                      <thead className="text-sm text-muted"><tr><th className="py-2 font-normal">Name</th><th className="py-2 text-right font-normal">Replies</th><th className="py-2 text-right font-normal">Chats</th></tr></thead>
                      <tbody className="divide-y divide-line border-t border-line">
                        {r.agents.map((a, i) => <tr key={i}><td className="py-2 [overflow-wrap:anywhere]">{a.name}</td><td className="py-2 text-right tabular-nums">{a.replies}</td><td className="py-2 text-right tabular-nums">{a.conversations}</td></tr>)}
                      </tbody>
                    </table>
                  ) : <p className="mt-2 text-muted">Nobody has replied in this period.</p>}
                </section>
              </div>
            </div>
          );
        }}
      </Load>
    </Page>
  );
}

/** Every day in the period, oldest first, so quiet days show as gaps. */
export function fillDays(data: Report["daily"], days: number, tz: string, now = Date.now()) {
  const counts = new Map(data.map((d) => [d.day, d.count]));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, count: counts.get(day) ?? 0 };
  });
}
const dayName = (day: string, long = false) => new Date(`${day}T00:00:00Z`).toLocaleDateString([], { timeZone: "UTC", day: "numeric", month: "short", ...(long && { weekday: "long" }) });

function Daily({ data, days, tz }: { data: Report["daily"]; days: number; tz: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const bars = fillDays(data, days, tz);
  const max = Math.max(...bars.map((b) => b.count), 1);
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => max / s <= 4) ?? Math.ceil(max / 4);
  const top = Math.ceil(max / step) * step;
  const every = { 7: 1, 30: 7, 90: 21 }[days] ?? 7;
  const at = hover !== null ? bars[hover] : null;
  return (
    <section>
      <h2 className="text-xl">Chats started each day</h2>
      <div aria-hidden="true" className="mt-5 flex gap-3">
        <div className="relative h-52 w-7 text-right text-xs text-muted tabular-nums">
          {Array.from({ length: top / step + 1 }, (_, i) => <span key={i} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(i * step * 100) / top}%` }}>{i * step}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-52" onPointerLeave={() => setHover(null)}>
            {Array.from({ length: top / step + 1 }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(i * step * 100) / top}%` }} />)}
            {bars.map((b, i) => (
              <div key={b.day} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} className="relative flex h-full flex-1 items-end justify-center px-px">
                <div className={cx("w-full max-w-7 rounded-t-[4px] bg-brand", hover !== null && hover !== i && "opacity-45")} style={{ height: `${(b.count * 100) / top}%` }} />
              </div>
            ))}
            {at && hover !== null && (
              <p className="pointer-events-none absolute -top-3 z-10 rounded-lg bg-ink px-3 py-1.5 text-sm whitespace-nowrap text-paper shadow-lg" style={hover < bars.length / 2 ? { left: `${(hover * 100) / bars.length}%` } : { right: `${((bars.length - 1 - hover) * 100) / bars.length}%` }}>
                <strong>{at.count}</strong> {at.count === 1 ? "chat" : "chats"}, {dayName(at.day, true)}
              </p>
            )}
          </div>
          <div className="mt-2 flex h-5 text-xs text-muted">
            {bars.map((b, i) => <span key={b.day} className="relative flex-1">{(bars.length - 1 - i) % every === 0 && <span className={cx("absolute whitespace-nowrap", i > bars.length - 3 && days > 7 ? "right-0" : "left-1/2 -translate-x-1/2")}>{dayName(b.day)}</span>}</span>)}
          </div>
        </div>
      </div>
      <details className="mt-3">
        <summary className="w-fit rounded text-sm underline">Show as a table</summary>
        <div className="mt-2 max-h-72 max-w-sm overflow-y-auto" tabIndex={0} role="region" aria-label="Chats per day">
          <table className="w-full text-left text-sm">
            <thead className="text-muted"><tr><th className="py-1 font-normal">Day</th><th className="py-1 text-right font-normal">Chats</th></tr></thead>
            <tbody className="divide-y divide-line border-t border-line">{bars.map((b) => <tr key={b.day}><td className="py-1">{dayName(b.day, true)}</td><td className="py-1 text-right tabular-nums">{b.count}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Ratings({ ratings, total }: { ratings: Report["ratings"]; total: number }) {
  const max = Math.max(...ratings.map((r) => r.count), 1);
  return (
    <section>
      <h2 className="text-xl">Ratings</h2>
      {total ? (
        <ul className="mt-3 grid gap-2">
          {[5, 4, 3, 2, 1].map((n) => {
            const count = ratings.find((r) => r.rating === n)?.count ?? 0;
            return (
              <li key={n} className="flex items-center gap-3">
                <span className="w-14 text-sm">{n} {n === 1 ? "star" : "stars"}</span>
                <span className="flex h-5 flex-1 items-center gap-2">
                  {count > 0 && <span className="h-full rounded-r-[4px] bg-brand" style={{ width: `${(count / max) * 85}%` }} />}
                  <span className="text-sm tabular-nums">{count}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-2 text-muted">No ratings in this period. Visitors are asked when a chat is closed.</p>}
    </section>
  );
}
