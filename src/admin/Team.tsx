"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Me } from "@/lib/types";
import { fullDate } from "@/inbox/format";
import { useMe } from "@/inbox/live";
import { api } from "@/ui/api";
import { Button, Confirm, CopyButton, cx, Dialog, Field, inputClass, Load, Notice, PageHeader, useSubmit, useToast } from "@/ui/kit";
import { Page } from "./Page";

type Role = Me["role"];
type Member = { id: string; name: string; email: string; role: Role; online: boolean };
type Invite = { id: string; email: string; role: Role; expiresAt: string };
const ROLE: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", AGENT: "Agent" };
const RANK: Record<Role, number> = { AGENT: 0, ADMIN: 1, OWNER: 2 };

export function Team() {
  const me = useMe();
  const queries = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ["team"], queryFn: () => api<{ members: Member[]; invites: Invite[] }>("team"), refetchInterval: 30_000 });
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<{ title: string; text: string; url: string } | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const refresh = () => queries.invalidateQueries({ queryKey: ["team"] });
  const attempt = (work: Promise<unknown>, done?: string) => work.then(() => done && toast(done), (e: Error) => toast(e.message, true)).then(refresh);
  const admin = me.role !== "AGENT";
  return (
    <Page>
      <PageHeader title="Team" actions={admin ? <Button onClick={() => setInviting(true)}>Invite someone</Button> : null}>
        Everyone here can answer chats, and edit saved replies and articles. Admins also manage the widget, settings and team.
      </PageHeader>
      <Load query={query}>
        {({ members, invites }) => (
          <>
            <ul className="divide-y divide-line rounded-xl border border-line bg-card">
              {members.map((m) => {
                const manage = m.id !== me.id && RANK[me.role] > RANK[m.role];
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                    <div className="min-w-52 flex-1 [overflow-wrap:anywhere]">
                      <p className="font-semibold">{m.name}{m.id === me.id && <span className="font-normal text-muted"> (you)</span>}</p>
                      <p className="text-sm text-muted">{m.email}</p>
                    </div>
                    <p className="flex w-24 items-center gap-2 text-sm">
                      <span aria-hidden="true" className={cx("size-2.5 rounded-full border-2", m.online ? "border-brand bg-brand" : "border-field")} />
                      {m.online ? "Available" : "Away"}
                    </p>
                    {manage && me.role === "OWNER" ? (
                      <select aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => void attempt(api(`team/${m.id}`, { method: "PATCH", json: { role: e.target.value } }), "Role changed")} className={cx(inputClass, "w-28")}>
                        <option value="AGENT">Agent</option>
                        <option value="ADMIN">Admin</option>
                      </select>
                    ) : <p className="w-28">{ROLE[m.role]}</p>}
                    {admin && (
                      <div className="flex w-52 justify-end gap-2">
                        {manage && (
                          <>
                            <Button variant="quiet" small onClick={() => void api<{ url: string }>(`team/${m.id}`, { method: "POST" }).then(
                              ({ url }) => setLink({ title: "Password reset link", text: `Send this to ${m.name} privately. It works once, for 24 hours.`, url }),
                              (e: Error) => toast(e.message, true),
                            )}>Reset password</Button>
                            <Button variant="plain" small aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m)}>Remove</Button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {invites.length > 0 && (
              <section className="mt-9">
                <h2 className="text-xl">Waiting to join</h2>
                <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-card">
                  {invites.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-3 p-4">
                      <div className="min-w-52 flex-1 [overflow-wrap:anywhere]">
                        <p className="font-semibold">{i.email}</p>
                        <p className="text-sm text-muted">{ROLE[i.role]}, link expires {fullDate(i.expiresAt)}</p>
                      </div>
                      <Button variant="plain" small aria-label={`Cancel invite for ${i.email}`} onClick={() => void attempt(api(`team/invites/${i.id}`, { method: "DELETE" }), "Invite cancelled")}>Cancel invite</Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </Load>
      {inviting && (
        <InviteForm
          onClose={() => setInviting(false)}
          onSent={({ url, email, emailed }) => {
            setInviting(false);
            void refresh();
            setLink({ title: "Invite ready", text: emailed ? `We emailed ${email}. You can also share this link.` : `Send this link to ${email}. It works once, for 7 days.`, url });
          }}
        />
      )}
      {link && (
        <Dialog title={link.title} onClose={() => setLink(null)}>
          <p className="text-muted">{link.text}</p>
          <input readOnly aria-label="Link" value={link.url} onFocus={(e) => e.target.select()} className={inputClass} />
          <div className="flex justify-end gap-2"><Button variant="quiet" small onClick={() => setLink(null)}>Done</Button><CopyButton text={link.url} label="Copy link" /></div>
        </Dialog>
      )}
      {removing && (
        <Confirm title={`Remove ${removing.name}?`} action="Remove" onClose={() => setRemoving(null)} onConfirm={async () => {
          await api(`team/${removing.id}`, { method: "DELETE" });
          await refresh();
        }}>
          They&apos;re logged out right away. Their open chats go back to the shared inbox, and the messages they sent stay.
        </Confirm>
      )}
    </Page>
  );
}

function InviteForm({ onClose, onSent }: { onClose: () => void; onSent: (r: { url: string; email: string; emailed: boolean }) => void }) {
  const me = useMe();
  const { busy, error, run } = useSubmit();
  return (
    <Dialog title="Invite someone" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const { email, role } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          void run(async () => onSent({ ...(await api<{ url: string; emailed: boolean }>("team/invites", { json: { email, role } })), email }));
        }}
      >
        <Field label="Email">{(p) => <input {...p} name="email" type="email" required className={inputClass} />}</Field>
        <Field label="Role">
          {(p) => (
            <select {...p} name="role" className={inputClass}>
              <option value="AGENT">Agent: answers chats</option>
              {me.role === "OWNER" && <option value="ADMIN">Admin: also manages settings and team</option>}
            </select>
          )}
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2"><Button variant="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>Create invite</Button></div>
      </form>
    </Dialog>
  );
}
