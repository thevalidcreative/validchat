"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCheck, Check, FileText, Info, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { linkify } from "@/lib/richtext";
import type { ConversationDto, ConversationStatus, MessageDto } from "@/lib/types";
import { api } from "@/ui/api";
import { Button, cx, inputClass, Notice, useToast } from "@/ui/kit";
import { RichText } from "@/ui/RichText";
import { Composer } from "./Composer";
import { Details } from "./Details";
import { clock, dayLabel, fileSize, STATUS_LABEL, visitorName } from "./format";
import { useThread } from "./useThread";
import { useLive, useMe } from "./live";

export type Patch = { status?: ConversationStatus; assignee?: string | null; tags?: string[] };

export function Thread({ id }: { id: string }) {
  const thread = useThread(id);
  const me = useMe();
  const live = useLive();
  const toast = useToast();
  const queries = useQueryClient();
  const [details, setDetails] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const team = useQuery({ queryKey: ["team"], queryFn: () => api<{ members: { id: string; name: string }[] }>("team") });
  const { conversation: c, messages, outbox } = thread;

  useLayoutEffect(() => {
    if (stick.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, outbox, thread.typing]);

  if (thread.deleted) return <Placeholder title="This chat was deleted" />;
  if (!c) {
    return thread.error ? (
      <div className="p-6">
        <Notice tone="error"><p>{thread.error.message}</p><Button variant="danger" small className="mt-2" onClick={() => void thread.reload()}>Try again</Button></Notice>
      </div>
    ) : (
      <div role="status" className="flex h-full items-center justify-center text-muted">Loading the chat…</div>
    );
  }

  const patch = (change: Patch) =>
    api<{ conversation: ConversationDto }>(`conversations/${id}`, { method: "PATCH", json: change }).then(
      (r) => {
        thread.setConversation(r.conversation);
        void thread.reload();
        void queries.invalidateQueries({ queryKey: ["conversations"] });
      },
      (e: Error) => toast(e.message, true),
    );

  const older = async () => {
    const el = log.current!;
    const from = el.scrollHeight;
    await thread.loadOlder().catch((e: Error) => toast(e.message, true));
    requestAnimationFrame(() => (el.scrollTop += el.scrollHeight - from));
  };

  const lastSent = messages.findLast((m) => m.from === "agent" && m.kind === "MESSAGE");

  return (
    <div className="grid h-full min-h-0 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <section aria-label={`Chat with ${visitorName(c.visitor)}`} className="flex min-h-0 min-w-0 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <Link href="/dashboard/inbox" aria-label="Back to the list" className="rounded-lg p-2 hover:bg-soft md:hidden"><ArrowLeft size={20} /></Link>
          <div className="min-w-0 flex-1 basis-20">
            <h2 className="truncate text-lg leading-tight">{visitorName(c.visitor)}</h2>
            <p className="truncate text-sm text-muted">{c.visitor ? (c.visitor.online ? "On your site now" : "Left your site") : ""}</p>
          </div>
          <select aria-label="Assigned to" value={c.assignee?.id ?? ""} onChange={(e) => void patch({ assignee: e.target.value || null })} className={cx(inputClass, "w-auto max-w-36 py-1 text-sm")}>
            <option value="">Unassigned</option>
            {/* Keeps a former teammate visible until the list refreshes. */}
            {c.assignee && !team.data?.members.some((m) => m.id === c.assignee!.id) && <option value={c.assignee.id}>{c.assignee.name}</option>}
            {team.data?.members.map((m) => <option key={m.id} value={m.id}>{m.id === me.id ? `${m.name} (you)` : m.name}</option>)}
          </select>
          <select aria-label="Status" value={c.status} onChange={(e) => void patch({ status: e.target.value as ConversationStatus })} className={cx(inputClass, "w-auto py-1 text-sm")}>
            {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {c.status !== "RESOLVED" && <Button small variant="quiet" className="max-sm:hidden" aria-label="Close chat" onClick={() => void patch({ status: "RESOLVED" })}><Check size={16} aria-hidden="true" /> Close</Button>}
          <button type="button" aria-label="Visitor details" aria-expanded={details} onClick={() => setDetails(!details)} className="rounded-lg p-2 hover:bg-soft xl:hidden"><Info size={20} /></button>
        </div>
        {!live.connected && <p role="status" className="bg-note px-4 py-1.5 text-sm">Live updates are off. Checking for new messages every few seconds.</p>}
        <div
          ref={log}
          role="log"
          aria-label="Messages"
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4 -outline-offset-2"
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          onLoadCapture={() => {
            if (stick.current && log.current) log.current.scrollTop = log.current.scrollHeight;
          }}
        >
          {thread.more && <div className="mb-3 text-center"><Button variant="quiet" small onClick={() => void older()}>Show earlier messages</Button></div>}
          <div className="flex flex-col gap-2">
            {messages.map((m, i) => (
              <Fragment key={m.id}>
                {(i === 0 || new Date(m.at).toDateString() !== new Date(messages[i - 1].at).toDateString()) && <p className="my-2 text-center text-sm text-muted">{dayLabel(m.at)}</p>}
                <Message m={m} showAuthor={messages[i - 1]?.author !== m.author || messages[i - 1]?.kind !== m.kind || messages[i - 1]?.from !== m.from} receipt={m === lastSent && !outbox.length ? c : undefined} />
              </Fragment>
            ))}
            {outbox.map((item) => (
              <div key={item.clientId} className="flex max-w-[85%] flex-col items-end gap-1 self-end">
                <div className={cx("rounded-2xl rounded-br-sm px-3.5 py-2 whitespace-pre-wrap opacity-75 [overflow-wrap:anywhere]", item.extra?.note ? "bg-note" : "bg-brand text-on-brand")}>{item.body || item.fileNames?.join(", ")}</div>
                {item.failed ? (
                  <p role="alert" className="text-sm text-danger">
                    Not sent: {item.failed}{" "}
                    <button type="button" className="underline" onClick={() => thread.retry(item.clientId)}>Try again</button>{" "}
                    <button type="button" className="underline" onClick={() => thread.discard(item.clientId)}>Discard</button>
                  </p>
                ) : (
                  <p className="text-xs text-muted">Sending</p>
                )}
              </div>
            ))}
            {thread.typing && <p className="text-sm text-muted">{thread.typing.name ?? visitorName(c.visitor)} is typing…</p>}
          </div>
        </div>
        <Composer id={id} visitor={c.visitor} onSend={thread.send} />
      </section>
      <aside aria-label="Visitor details" className={cx("overflow-y-auto border-line bg-card xl:block xl:border-l", details ? "fixed inset-0 z-30 xl:static" : "hidden")}>
        <div className="flex justify-end p-2 xl:hidden"><Button variant="plain" aria-label="Close details" onClick={() => setDetails(false)}><X size={20} /></Button></div>
        <Details c={c} patch={patch} />
      </aside>
    </div>
  );
}

function Message({ m, showAuthor, receipt }: { m: MessageDto; showAuthor: boolean; receipt?: ConversationDto }) {
  if (m.kind === "EVENT") return <p className="my-1 text-center text-sm text-muted">{m.body}, {clock(m.at)}</p>;
  const mine = m.from === "agent";
  const note = m.kind === "NOTE";
  const state = receipt && (receipt.visitorReadSeq >= m.seq ? "Read" : receipt.visitorDeliveredSeq >= m.seq ? "Delivered" : "Sent");
  return (
    <div className={cx("flex max-w-[85%] flex-col gap-1", mine ? "items-end self-end" : "items-start self-start")}>
      {(showAuthor || note) && mine && <p className="text-sm font-semibold">{m.author ?? "Former teammate"}{note && <span className="font-normal text-muted"> left a private note</span>}</p>}
      {m.body && (
        <div className={cx("rounded-2xl px-3.5 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]", note ? "rounded-br-sm bg-note" : mine ? "rounded-br-sm bg-brand text-on-brand" : "rounded-bl-sm bg-soft")}>
          <RichText parts={linkify(m.body)} />
        </div>
      )}
      {m.files.map((f) =>
        f.mime.startsWith("image/") ? (
          <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, signed, one-off image */}
            <img src={f.url} alt={f.name} className="max-h-64 max-w-full rounded-xl" />
          </a>
        ) : (
          <a key={f.id} href={f.url} download={f.name} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 hover:bg-soft">
            <FileText size={18} aria-hidden="true" /> {f.name} <span className="text-sm text-muted">{fileSize(f.size)}</span>
          </a>
        ),
      )}
      <p className="flex items-center gap-1 text-xs text-muted">
        <time dateTime={m.at}>{clock(m.at)}</time>
        {state && <>{state === "Sent" ? <Check size={14} aria-hidden="true" /> : <CheckCheck size={14} aria-hidden="true" className={state === "Read" ? "text-brand" : ""} />} {state}</>}
      </p>
    </div>
  );
}

export const Placeholder = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
    <h2 className="text-xl">{title}</h2>
    <div className="max-w-[45ch] text-muted">{children ?? <Link href="/dashboard/inbox" className="underline">Back to the inbox</Link>}</div>
  </div>
);
