"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/ui/api";
import { Button, Confirm, Dialog, Empty, Field, inputClass, Load, Notice, PageHeader, useSubmit, useToast } from "@/ui/kit";
import { Page } from "./Page";

type Reply = { id: string; shortcut: string; body: string };

export function Replies() {
  const query = useQuery({ queryKey: ["saved-replies"], queryFn: () => api<{ replies: Reply[] }>("saved-replies") });
  const queries = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<Reply | "new" | null>(null);
  const [deleting, setDeleting] = useState<Reply | null>(null);
  const refresh = () => queries.invalidateQueries({ queryKey: ["saved-replies"] });
  const add = <Button onClick={() => setEditing("new")}>New saved reply</Button>;
  return (
    <Page>
      <PageHeader title="Saved replies" actions={query.data?.replies.length ? add : null}>
        Answers you write once and reuse. In a chat, type / and the shortcut.
      </PageHeader>
      <Load query={query}>
        {({ replies }) =>
          replies.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-card">
              {replies.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4">
                  <h2 className="w-36 shrink-0 font-sans font-bold [overflow-wrap:anywhere]">/{r.shortcut}</h2>
                  <p className="line-clamp-3 min-w-48 flex-1 whitespace-pre-line [overflow-wrap:anywhere]">{r.body}</p>
                  <div className="flex gap-2">
                    <Button variant="quiet" small aria-label={`Edit ${r.shortcut}`} onClick={() => setEditing(r)}>Edit</Button>
                    <Button variant="plain" small aria-label={`Delete ${r.shortcut}`} onClick={() => setDeleting(r)}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No saved replies yet" action={add}>Good first ones: your delivery times, your returns policy, and how to book.</Empty>
          )
        }
      </Load>
      {editing && (
        <ReplyForm
          reply={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            await refresh();
            setEditing(null);
            toast("Saved reply stored");
          }}
        />
      )}
      {deleting && (
        <Confirm title={`Delete /${deleting.shortcut}?`} action="Delete reply" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api(`saved-replies/${deleting.id}`, { method: "DELETE" });
          await refresh();
        }}>
          It disappears for your whole team. Messages already sent stay as they are.
        </Confirm>
      )}
    </Page>
  );
}

function ReplyForm({ reply, onClose, onSaved }: { reply: Reply | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const { busy, error, run } = useSubmit();
  return (
    <Dialog title={reply ? "Edit saved reply" : "New saved reply"} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const json = Object.fromEntries(new FormData(e.currentTarget));
          if (await run(() => api(reply ? `saved-replies/${reply.id}` : "saved-replies", { method: reply ? "PATCH" : "POST", json }))) await onSaved();
        }}
      >
        <Field label="Shortcut" hint="Letters, numbers and dashes, such as refunds">
          {(p) => <input {...p} name="shortcut" required maxLength={31} defaultValue={reply?.shortcut} className={inputClass} />}
        </Field>
        <Field label="Reply" hint="{name} becomes the visitor's name and {agent} becomes yours.">
          {(p) => <textarea {...p} name="body" required rows={7} maxLength={5000} defaultValue={reply?.body} className={inputClass} />}
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>Save reply</Button>
        </div>
      </form>
    </Dialog>
  );
}
