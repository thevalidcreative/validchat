"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { WEBHOOK_EVENTS, type OfficeHours } from "@/lib/settings";
import { fullDate } from "@/inbox/format";
import { api } from "@/ui/api";
import { buttonClass } from "@/ui/classes";
import { Button, Confirm, CopyButton, cx, Dialog, Field, inputClass, Load, Notice, PageHeader, Section, Switch, useSubmit, useToast } from "@/ui/kit";
import { Page } from "./Page";
import { useSettings, type Settings } from "./settings";

type Save = ReturnType<typeof useSettings>["save"];

export function SettingsPage() {
  const { query, save } = useSettings();
  return (
    <Page>
      <PageHeader title="Settings" />
      <Load query={query}>
        {(s) => (
          <>
            <Business s={s} save={save} />
            <Hours s={s} save={save} />
            <Ai s={s} save={save} />
            <Privacy s={s} save={save} />
            <Tags />
            <Webhooks />
            <Section title="Export" hint="Every chat, with notes and visitor details.">
              <div className="flex flex-wrap gap-2">
                <a href="/api/export?format=csv" download className={buttonClass("quiet")}>Download CSV</a>
                <a href="/api/export?format=json" download className={buttonClass("quiet")}>Download JSON lines</a>
              </div>
            </Section>
          </>
        )}
      </Load>
    </Page>
  );
}

function Business({ s, save }: { s: Settings; save: Save }) {
  const toast = useToast();
  const { busy, error, run } = useSubmit();
  return (
    <Section title="Business" hint="Shown to visitors unless the widget has its own title.">
      <form className="flex max-w-md items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("name"));
        void run(async () => (await save({ name }), toast("Name saved")));
      }}>
        <div className="flex-1"><Field label="Business name" error={error}>{(p) => <input {...p} name="name" required maxLength={80} defaultValue={s.name} className={inputClass} />}</Field></div>
        <Button type="submit" variant="quiet" busy={busy}>Save</Button>
      </form>
    </Section>
  );
}

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Hours({ s, save }: { s: Settings; save: Save }) {
  const toast = useToast();
  const { busy, error, run } = useSubmit();
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Nobody has chosen a zone while hours are off, so start from this device's.
  const [hours, setHours] = useState<OfficeHours>(() => (s.officeHours.enabled ? s.officeHours : { ...s.officeHours, timezone: s.officeHours.timezone === "UTC" ? local : s.officeHours.timezone }));
  const setDay = (i: number, change: Partial<OfficeHours["days"][number]>) => setHours({ ...hours, days: hours.days.map((d, j) => (i === j ? { ...d, ...change } : d)) });
  const zones = [...new Set([hours.timezone, local, "UTC", ...Intl.supportedValuesOf("timeZone")])].sort();
  return (
    <Section title="Office hours" hint="Outside them the widget says when you're back and asks for an email address.">
      <form className="grid gap-5" onSubmit={(e) => {
        e.preventDefault();
        void run(async () => (await save({ officeHours: hours }), toast("Office hours saved")));
      }}>
        <Switch label="Keep office hours" hint="When off, the widget only looks at whether someone is available." checked={hours.enabled} onChange={(enabled) => setHours({ ...hours, enabled })} />
        {hours.enabled && (
          <>
            <Field label="Time zone">
              {(p) => <select {...p} value={hours.timezone} onChange={(e) => setHours({ ...hours, timezone: e.target.value })} className={inputClass}>{zones.map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}</select>}
            </Field>
            <ul className="grid gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((i) => {
                const d = hours.days[i];
                return (
                  <li key={i} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1">
                    <label className="flex w-32 items-center gap-2"><input type="checkbox" checked={d.on} onChange={(e) => setDay(i, { on: e.target.checked })} className="size-4 accent-brand" />{WEEK[i]}</label>
                    {d.on ? (
                      <span className="flex items-center gap-2">
                        <input type="time" step={300} required aria-label={`${WEEK[i]} opens`} value={d.from} onChange={(e) => setDay(i, { from: e.target.value })} className={cx(inputClass, "w-32")} />
                        to
                        <input type="time" step={300} required aria-label={`${WEEK[i]} closes`} value={d.to} onChange={(e) => setDay(i, { to: e.target.value })} className={cx(inputClass, "w-32")} />
                      </span>
                    ) : <span className="text-muted">Closed</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <div><Button type="submit" variant="quiet" busy={busy}>Save office hours</Button></div>
      </form>
    </Section>
  );
}

function Ai({ s, save }: { s: Settings; save: Save }) {
  const toast = useToast();
  return (
    <Section title="Reply suggestions" hint="Drafts written by AI. Nothing is sent until an agent sends it.">
      {s.aiAvailable ? (
        <Switch
          label="Offer suggested replies"
          hint="Adds a button to the chat. Pressing it sends the recent messages and your help articles to Anthropic. Visitor names and emails are left out unless they appear in a message."
          checked={s.aiEnabled}
          onChange={(aiEnabled) => void save({ aiEnabled }).catch((e: Error) => toast(e.message, true))}
        />
      ) : <p className="text-muted">Not available on this server. Whoever runs it can turn this on by setting ANTHROPIC_API_KEY.</p>}
    </Section>
  );
}

function Privacy({ s, save }: { s: Settings; save: Save }) {
  const toast = useToast();
  const [pending, setPending] = useState<number | null>(null);
  const store = async (days: number | null) => (await save({ retentionDays: days }), toast("Saved"));
  return (
    <Section title="Privacy" hint="Consent and your policy link are in the widget's settings. To erase one person, open their chat and choose Erase this visitor.">
      <Field label="Delete old chats automatically" hint="Counted from the last message, whether the chat is open or closed.">
        {(p) => (
          <select {...p} value={String(s.retentionDays ?? "")} onChange={(e) => {
            const days = e.target.value ? Number(e.target.value) : null;
            if (days) setPending(days);
            else void store(null).catch((err: Error) => toast(err.message, true));
          }} className={cx(inputClass, "max-w-xs")}>
            <option value="">Never</option>
            {[...new Set([30, 90, 180, 365, 730, ...(s.retentionDays ? [s.retentionDays] : [])])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>After {d} days</option>)}
          </select>
        )}
      </Field>
      {pending && (
        <Confirm title={`Delete chats after ${pending} days?`} action="Turn on deletion" onClose={() => setPending(null)} onConfirm={() => store(pending)}>
          Chats with no message for longer than this are deleted within the hour, with their files. This can&apos;t be undone.
        </Confirm>
      )}
    </Section>
  );
}

type Tag = { id: string; name: string; count: number };
function Tags() {
  const queries = useQueryClient();
  const query = useQuery({ queryKey: ["tags"], queryFn: () => api<{ tags: Tag[] }>("tags") });
  const [deleting, setDeleting] = useState<Tag | null>(null);
  return (
    <Section title="Tags" hint="Add new ones from a chat's details.">
      <Load query={query}>
        {({ tags }) => tags.length ? (
          <ul className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <li key={t.id} className="flex items-center rounded-lg bg-soft pl-3">{t.name}<span className="ml-2 text-sm text-muted">{t.count}<span className="sr-only"> chats</span></span>
                <button type="button" aria-label={`Delete tag ${t.name}`} className="rounded-lg px-3 py-1.5" onClick={() => setDeleting(t)}>×</button>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">No tags yet.</p>}
      </Load>
      {deleting && (
        <Confirm title={`Delete the tag ${deleting.name}?`} action="Delete tag" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api(`tags/${deleting.id}`, { method: "DELETE" });
          await Promise.all([queries.invalidateQueries({ queryKey: ["tags"] }), queries.invalidateQueries({ queryKey: ["conversations"] })]);
        }}>
          It&apos;s taken off {deleting.count} {deleting.count === 1 ? "chat" : "chats"}. The chats stay.
        </Confirm>
      )}
    </Section>
  );
}

type Hook = { id: string; url: string; secret: string; events: string[]; enabled: boolean; lastStatus: string | null; lastAt: string | null };
const EVENT_LABEL: Record<string, string> = { "conversation.created": "New chat", "message.created": "New message", "conversation.resolved": "Chat closed", "conversation.rated": "Chat rated" };

function Webhooks() {
  const queries = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ["webhooks"], queryFn: () => api<{ webhooks: Hook[] }>("webhooks") });
  const [editing, setEditing] = useState<Hook | "new" | null>(null);
  const [deleting, setDeleting] = useState<Hook | null>(null);
  const [testing, setTesting] = useState("");
  const refresh = () => queries.invalidateQueries({ queryKey: ["webhooks"] });
  const test = async (h: Hook) => {
    setTesting(h.id);
    await api<{ ok: boolean; status: string }>(`webhooks/${h.id}`, { method: "POST" }).then((r) => toast(r.ok ? `It answered ${r.status}` : `Failed: ${r.status}`, !r.ok), (e: Error) => toast(e.message, true));
    setTesting("");
    await refresh();
  };
  return (
    <Section title="Webhooks" hint="Tell another system when something happens. Each request is signed with the webhook's secret.">
      <Load query={query}>
        {({ webhooks }) => (
          <>
            {webhooks.length > 0 && (
              <ul className="divide-y divide-line rounded-xl border border-line bg-card">
                {webhooks.map((h) => (
                  <li key={h.id} className="grid gap-2 p-4">
                    <p className="font-semibold [overflow-wrap:anywhere]">{h.url}{!h.enabled && <span className="font-normal text-muted"> (paused)</span>}</p>
                    <p className="text-sm text-muted">{h.events.map((e) => EVENT_LABEL[e] ?? e).join(", ")}</p>
                    <p className="text-sm text-muted">{h.lastAt ? `Last answer: ${h.lastStatus}, ${fullDate(h.lastAt)}` : "Nothing sent yet"}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="quiet" small busy={testing === h.id} onClick={() => void test(h)}>Send a test</Button>
                      <CopyButton text={h.secret} label="Copy secret" />
                      <Button variant="quiet" small onClick={() => setEditing(h)}>Edit</Button>
                      <Button variant="plain" small onClick={() => setDeleting(h)}>Delete</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div><Button variant="quiet" onClick={() => setEditing("new")}>Add a webhook</Button></div>
          </>
        )}
      </Load>
      {editing && <HookForm hook={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={async () => (await refresh(), setEditing(null), toast("Webhook saved"))} />}
      {deleting && (
        <Confirm title="Delete this webhook?" action="Delete webhook" onClose={() => setDeleting(null)} onConfirm={async () => (await api(`webhooks/${deleting.id}`, { method: "DELETE" }), refresh())}>
          {deleting.url} stops receiving events.
        </Confirm>
      )}
    </Section>
  );
}

function HookForm({ hook, onClose, onSaved }: { hook: Hook | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const { busy, error, run } = useSubmit();
  const [enabled, setEnabled] = useState(hook?.enabled ?? true);
  return (
    <Dialog title={hook ? "Edit webhook" : "Add a webhook"} onClose={onClose}>
      <form className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const json = { url: form.get("url"), events: form.getAll("events"), enabled };
        if (await run(() => api(hook ? `webhooks/${hook.id}` : "webhooks", { method: hook ? "PATCH" : "POST", json }))) await onSaved();
      }}>
        <Field label="Address" hint="A public https address that accepts POST requests.">{(p) => <input {...p} name="url" type="url" required maxLength={500} placeholder="https://" defaultValue={hook?.url} className={inputClass} />}</Field>
        <fieldset>
          <legend className="mb-1 font-semibold">Send when</legend>
          {WEBHOOK_EVENTS.map((e) => <label key={e} className="flex items-center gap-2 py-1"><input type="checkbox" name="events" value={e} defaultChecked={hook ? hook.events.includes(e) : true} className="size-4 accent-brand" />{EVENT_LABEL[e]} <code className="text-sm text-muted">{e}</code></label>)}
        </fieldset>
        <Switch label="Active" checked={enabled} onChange={setEnabled} />
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2"><Button variant="quiet" onClick={onClose}>Cancel</Button><Button type="submit" busy={busy}>Save webhook</Button></div>
      </form>
    </Dialog>
  );
}
