"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ConversationDto } from "@/lib/types";
import { api } from "@/ui/api";
import { Button, Confirm, Field, inputClass, useSubmit, useToast } from "@/ui/kit";
import { fullDate, visitorName } from "./format";
import { useMe } from "./live";
import type { Patch } from "./Thread";

export function Details({ c, patch }: { c: ConversationDto; patch: (change: Patch) => Promise<void> }) {
  const me = useMe();
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<"chat" | "visitor" | null>(null);
  const [editing, setEditing] = useState(false);
  const v = c.visitor;
  const admin = me.role !== "AGENT";
  const facts: [string, React.ReactNode][] = v
    ? [
        ["Email", v.email ?? "Not given"],
        ["Site", v.site],
        ["Page", v.pageUrl ? <a href={v.pageUrl} target="_blank" rel="noopener noreferrer" className="underline">{v.pageTitle || v.pageUrl}</a> : "Unknown"],
        ["Language", v.locale ?? "Unknown"],
        ["First seen", fullDate(v.firstSeenAt)],
        ["Privacy notice", v.consentAt ? `Accepted ${fullDate(v.consentAt)}` : "Not asked"],
      ]
    : [];
  return (
    <div className="grid gap-6 p-5">
      <section>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg [overflow-wrap:anywhere]">{visitorName(v)}</h3>
          {v && !editing && <Button variant="quiet" small onClick={() => setEditing(true)}>Edit</Button>}
        </div>
        {v && editing ? (
          <EditVisitor id={v.id} name={v.name ?? ""} email={v.email ?? ""} done={() => setEditing(false)} />
        ) : (
          <dl className="mt-3 grid gap-2.5 text-sm">
            {facts.map(([k, value]) => (
              <div key={k}><dt className="text-muted">{k}</dt><dd className="[overflow-wrap:anywhere]">{value}</dd></div>
            ))}
          </dl>
        )}
      </section>
      {c.rating && (
        <section>
          <h3>Rating</h3>
          <p>{c.rating} out of 5</p>
          {c.ratingComment && <p className="mt-1 text-sm text-muted">“{c.ratingComment}”</p>}
        </section>
      )}
      <Tags c={c} patch={patch} />
      {admin && (
        <section className="grid justify-items-start gap-2 border-t border-line pt-5">
          <Button variant="danger" small onClick={() => setConfirm("chat")}>Delete this chat</Button>
          {v && <Button variant="danger" small onClick={() => setConfirm("visitor")}>Erase this visitor</Button>}
        </section>
      )}
      {confirm && (
        <Confirm
          title={confirm === "chat" ? "Delete this chat?" : "Erase this visitor?"}
          action={confirm === "chat" ? "Delete chat" : "Erase visitor"}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            await api(confirm === "chat" ? `conversations/${c.id}` : `visitors/${v!.id}`, { method: "DELETE" });
            toast(confirm === "chat" ? "Chat deleted" : "Visitor erased");
            router.push("/dashboard/inbox");
          }}
        >
          {confirm === "chat" ? "Its messages and files are removed for good." : "Their name, email, and every chat and file they sent are removed for good. Use this for privacy requests."}
        </Confirm>
      )}
    </div>
  );
}

function EditVisitor({ id, name, email, done }: { id: string; name: string; email: string; done: () => void }) {
  const { busy, error, run } = useSubmit();
  return (
    <form
      className="mt-3 grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const json = Object.fromEntries(new FormData(e.currentTarget));
        if (await run(() => api(`visitors/${id}`, { method: "PATCH", json }))) done();
      }}
    >
      <Field label="Name">{(p) => <input {...p} name="name" defaultValue={name} maxLength={80} className={inputClass} />}</Field>
      <Field label="Email" error={error}>{(p) => <input {...p} name="email" type="email" defaultValue={email} className={inputClass} />}</Field>
      <div className="flex gap-2"><Button type="submit" small busy={busy}>Save</Button><Button variant="quiet" small onClick={done}>Cancel</Button></div>
    </form>
  );
}

function Tags({ c, patch }: { c: ConversationDto; patch: (change: Patch) => Promise<void> }) {
  const queries = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const all = useQuery({ queryKey: ["tags"], queryFn: () => api<{ tags: { id: string; name: string }[] }>("tags") });
  const ids = c.tags.map((t) => t.id);
  const add = async () => {
    const value = name.trim();
    if (!value) return;
    try {
      const { tag } = await api<{ tag: { id: string } }>("tags", { json: { name: value } });
      setName("");
      await patch({ tags: [...new Set([...ids, tag.id])] });
      await queries.invalidateQueries({ queryKey: ["tags"] });
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <section>
      <h3>Tags</h3>
      {c.tags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {c.tags.map((t) => (
            <li key={t.id} className="flex items-center rounded-md bg-soft pl-2 text-sm">
              {t.name}
              <button type="button" aria-label={`Remove tag ${t.name}`} className="rounded px-2 py-1" onClick={() => void patch({ tags: ids.filter((i) => i !== t.id) })}>×</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-2 flex gap-2" onSubmit={(e) => (e.preventDefault(), void add())}>
        <input aria-label="Add a tag" placeholder="Add a tag" list="all-tags" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} py-1 text-sm`} />
        <datalist id="all-tags">{all.data?.tags.filter((t) => !ids.includes(t.id)).map((t) => <option key={t.id} value={t.name} />)}</datalist>
        <Button type="submit" variant="quiet" small>Add</Button>
      </form>
    </section>
  );
}
