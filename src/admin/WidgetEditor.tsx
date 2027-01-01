"use client";

import { useEffect, useRef, useState } from "react";
import { readableOn } from "@/lib/color";
import { LANGUAGES, type WidgetConfig } from "@/lib/settings";
import { launcherText } from "@/widget/launcher-text";
import { fullDate } from "@/inbox/format";
import { Button, Confirm, CopyButton, cx, Field, inputClass, Load, Notice, PageHeader, Switch, useSubmit, useToast } from "@/ui/kit";
import { Page } from "./Page";
import { useSettings, type Settings } from "./settings";

export function WidgetEditor() {
  const { query, save } = useSettings();
  return (
    <Page>
      <PageHeader title="Widget" >Put the chat on your website and decide how it looks.</PageHeader>
      <Load query={query}>{(s) => <><Install s={s} save={save} refetch={query.refetch} /><Design s={s} save={save} /></>}</Load>
    </Page>
  );
}

type Save = ReturnType<typeof useSettings>["save"];

function Install({ s, save, refetch }: { s: Settings; save: Save; refetch: () => unknown }) {
  const toast = useToast();
  const { busy, error, run } = useSubmit();
  const [domain, setDomain] = useState("");
  const [rotating, setRotating] = useState(false);
  const snippet = `<script async src="${window.location.origin}/widget.js" data-key="${s.key}"></script>`;
  const seen = Boolean(s.widgetSeenAt);
  // While someone is installing it, notice the first visit without a reload.
  useEffect(() => {
    if (seen) return;
    const timer = setInterval(refetch, 5000);
    return () => clearInterval(timer);
  }, [seen, refetch]);
  return (
    <section className="mb-10 grid gap-6 rounded-2xl border border-line bg-card p-5 md:p-7">
      <div>
        <h2 className="text-xl">1. List your website</h2>
        <p className="mt-1 text-muted">The chat refuses to open anywhere else. The www version is included. Use *.example.com for every subdomain, and localhost for testing.</p>
        {s.allowedDomains.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {s.allowedDomains.map((d) => (
              <li key={d} className="flex items-center rounded-lg bg-soft pl-3 font-semibold">
                {d}
                <button type="button" aria-label={`Remove ${d}`} className="rounded-lg px-3 py-1.5" disabled={busy} onClick={() => void run(() => save({ allowedDomains: s.allowedDomains.filter((x) => x !== d) }))}>×</button>
              </li>
            ))}
          </ul>
        )}
        <form className="mt-3 flex max-w-md items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await save({ allowedDomains: [...s.allowedDomains, domain] });
            setDomain("");
          });
        }}>
          <div className="flex-1"><Field label="Add a domain" error={error}>{(p) => <input {...p} required placeholder="example.com" value={domain} onChange={(e) => setDomain(e.target.value)} className={inputClass} />}</Field></div>
          <Button type="submit" variant="quiet" busy={busy} className={cx(error && "mb-6")}>Add</Button>
        </form>
      </div>
      <div>
        <h2 className="text-xl">2. Paste this into your site</h2>
        <p className="mt-1 text-muted">Put it just before &lt;/body&gt; on every page. In a site builder, use its &quot;custom code&quot; or &quot;footer scripts&quot; box.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-soft p-3">
          <code className="min-w-0 flex-1 basis-72 text-sm [overflow-wrap:anywhere]">{snippet}</code>
          <CopyButton text={snippet} label="Copy snippet" />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="flex items-center gap-2.5">
          <span aria-hidden="true" className={cx("size-3 rounded-full", seen ? "bg-brand" : "bg-lamp")} />
          {seen ? <span><strong>Installed.</strong> First seen on {s.widgetSeenHost}, {fullDate(s.widgetSeenAt!)}.</span> : <span><strong>Waiting for the first visit.</strong> Open your site after adding the snippet.</span>}
        </p>
        <Button variant="plain" small onClick={() => setRotating(true)}>Replace the site key</Button>
      </div>
      {rotating && (
        <Confirm title="Replace the site key?" action="Replace key" onClose={() => setRotating(false)} onConfirm={async () => {
          await save({ rotateKey: true });
          toast("New key ready. Update the snippet on your site.");
        }}>
          The chat stops working on your site until you paste the new snippet. Do this if the old key is being misused.
        </Confirm>
      )}
    </section>
  );
}

function Design({ s, save }: { s: Settings; save: Save }) {
  const toast = useToast();
  const { busy, error, run } = useSubmit();
  const [config, setConfig] = useState(s.widget);
  const [closed, setClosed] = useState(false);
  const set = <K extends keyof WidgetConfig>(key: K, value: WidgetConfig[K]) => setConfig((c) => ({ ...c, [key]: value }));
  const dirty = JSON.stringify(config) !== JSON.stringify(s.widget);
  const text = (key: "title" | "greeting" | "awayMessage" | "launcherLabel" | "privacyUrl", label: string, max: number, hint?: string, long?: boolean) => (
    <Field label={label} hint={hint}>
      {(p) => long
        ? <textarea {...p} rows={2} maxLength={max} value={config[key]} onChange={(e) => set(key, e.target.value)} className={inputClass} />
        : <input {...p} maxLength={max} type={key === "privacyUrl" ? "url" : "text"} value={config[key]} onChange={(e) => set(key, e.target.value)} className={inputClass} />}
    </Field>
  );
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <form className="grid content-start gap-5" onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const saved = await save({ widget: config });
          setConfig(saved.widget);
          toast("Widget saved");
        });
      }}>
        <h2 className="text-xl">Look and words</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Colour">
            {(p) => (
              <div className="flex gap-2">
                <input type="color" aria-label="Pick a colour" value={/^#[0-9a-f]{6}$/i.test(config.color) ? config.color : "#0f5c4a"} onChange={(e) => set("color", e.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-field bg-card p-1" />
                <input {...p} required pattern="#[0-9a-fA-F]{6}" title="Six digits after #, such as #0f5c4a" value={config.color} onChange={(e) => set("color", e.target.value)} className={inputClass} />
              </div>
            )}
          </Field>
          <Choice label="Background" value={config.theme} onChange={(v) => set("theme", v)} options={{ auto: "Match the visitor's device", light: "Light", dark: "Dark" }} />
          <Choice label="Language" value={config.language} onChange={(v) => set("language", v)} options={{ auto: "Match the visitor's browser", ...LANGUAGES }} />
          <Choice label="Side of the page" value={config.position} onChange={(v) => set("position", v)} options={{ right: "Right", left: "Left" }} />
          <Field label="Distance from the bottom" hint="In pixels. Raise it if it covers something.">{(p) => <input {...p} type="number" required min={0} max={200} value={config.offset} onChange={(e) => set("offset", Number(e.target.value))} className={inputClass} />}</Field>
          {text("launcherLabel", "Text on the button", 30, "Empty shows only the icon.")}
        </div>
        {text("title", "Chat title", 60, `Empty uses "${s.name}".`)}
        {text("greeting", "First message", 300, "Empty uses a greeting in the visitor's language.", true)}
        {text("awayMessage", "Message when nobody is available", 300, "Shown outside office hours and when everyone is away.", true)}
        <h2 className="mt-4 text-xl">Contact details and privacy</h2>
        <Choice label="Ask for name and email" value={config.askContact} onChange={(v) => set("askContact", v)} options={{ no: "Never", optional: "Ask, but let them skip", required: "Email required before the chat starts" }} />
        <Switch label="Ask for consent first" hint="Visitors accept a short notice before they can write. The time they agreed is stored." checked={config.requireConsent} onChange={(on) => set("requireConsent", on)} />
        {text("privacyUrl", "Link to your privacy policy", 300)}
        {error && <Notice tone="error">{error}</Notice>}
        <div className="sticky bottom-0 z-10 -mx-2 flex items-center gap-3 bg-paper px-2 py-3">
          <Button type="submit" busy={busy} disabled={!dirty}>Save widget</Button>
          {dirty && <Button variant="plain" onClick={() => setConfig(s.widget)}>Undo changes</Button>}
          {dirty && <span className="text-sm text-muted">Not live yet</span>}
        </div>
      </form>
      <Preview config={config} name={s.name} closed={closed} setClosed={setClosed} />
    </div>
  );
}

function Choice<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: Record<T, string> }) {
  return (
    <Field label={label}>
      {(p) => (
        <select {...p} value={value} onChange={(e) => onChange(e.target.value as T)} className={inputClass}>
          {Object.entries<string>(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      )}
    </Field>
  );
}

/** The real chat window in preview mode, next to a copy of the button. */
function Preview({ config, name, closed, setClosed }: { config: WidgetConfig; name: string; closed: boolean; setClosed: (v: boolean) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && e.data?.vc === 1 && e.data.type === "ready") setReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => {
    if (ready && /^#[0-9a-f]{6}$/i.test(config.color)) frame.current?.contentWindow?.postMessage({ vc: 1, type: "preview", config, name, closed }, window.location.origin);
  }, [ready, config, name, closed]);
  return (
    <section aria-label="Live preview" className="self-start lg:sticky lg:top-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl">Preview</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} className="size-4 accent-brand" /> Nobody available</label>
      </div>
      <div className={cx("mt-3 grid gap-3 rounded-2xl bg-soft p-4", config.position === "right" ? "justify-items-end" : "justify-items-start")}>
        <iframe ref={frame} src="/widget/frame?preview=1" title="Chat preview" className="h-[34rem] w-full rounded-2xl bg-white shadow-lg [color-scheme:normal]" />
        <div aria-hidden="true" className="flex h-14 min-w-14 items-center justify-center gap-2.5 rounded-[18px] px-4 text-[15px] font-semibold shadow-lg" style={{ background: config.color, color: readableOn(/^#[0-9a-f]{6}$/i.test(config.color) ? config.color : "#0f5c4a") }}>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d="M4 5h16v11H11l-5 4v-4H4z" /><path d="M8 9.5h8M8 12.5h5" /></svg>
          {config.launcherLabel}
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">Without text, screen readers hear &quot;{launcherText(config.language, navigator.languages).open}&quot; on the button.</p>
    </section>
  );
}
