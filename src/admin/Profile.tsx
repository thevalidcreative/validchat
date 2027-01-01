"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import type { Me } from "@/lib/types";
import { soundOn, useMe } from "@/inbox/live";
import { api } from "@/ui/api";
import { Button, Field, inputClass, Notice, PageHeader, Section, Switch, useSubmit, useToast } from "@/ui/kit";
import { Page } from "./Page";

const never = () => () => {};

export function Profile() {
  const me = useMe();
  const queries = useQueryClient();
  const toast = useToast();
  const details = useSubmit();
  const password = useSubmit();
  const [email, setEmail] = useState(me.email);
  const save = async (json: object) => {
    await api("me", { method: "PATCH", json });
    await queries.invalidateQueries({ queryKey: ["me"] });
  };
  return (
    <Page>
      <PageHeader title="Your profile" />
      <Section title="Your details">
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const json = Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v !== ""));
          void details.run(async () => (await save(json), toast("Profile saved")));
        }}>
          <Field label="Name" hint="Customers see this next to your replies.">{(p) => <input {...p} name="name" required maxLength={80} defaultValue={me.name} autoComplete="name" className={inputClass} />}</Field>
          <Field label="Email" hint="You log in with this.">{(p) => <input {...p} name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className={inputClass} />}</Field>
          {email !== me.email && <Field label="Current password" hint="Needed to change your email.">{(p) => <input {...p} name="currentPassword" type="password" required autoComplete="current-password" className={inputClass} />}</Field>}
          {details.error && <Notice tone="error">{details.error}</Notice>}
          <div><Button type="submit" busy={details.busy}>Save details</Button></div>
        </form>
      </Section>
      <Section title="Notifications">
        <Sound />
        <BrowserNotifications />
        {me.features.email ? (
          <Switch
            label="Email me about missed chats"
            hint="Sent when a message is still unread after a minute. Chats assigned to someone email only that person."
            checked={me.emailNotify}
            onChange={(on) => {
              queries.setQueryData<Me>(["me"], { ...me, emailNotify: on });
              save({ emailNotify: on }).catch((e: Error) => toast(e.message, true));
            }}
          />
        ) : <p className="text-sm text-muted">Email alerts for missed chats are off because this server has no email account set up (SMTP_URL).</p>}
      </Section>
      <Section title="Password" hint="Changing it logs you out everywhere else.">
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          void password.run(async () => {
            await save(Object.fromEntries(new FormData(form)));
            form.reset();
            toast("Password changed");
          });
        }}>
          <Field label="Current password">{(p) => <input {...p} name="currentPassword" type="password" required autoComplete="current-password" className={inputClass} />}</Field>
          <Field label="New password" hint="At least 10 characters.">{(p) => <input {...p} name="newPassword" type="password" required minLength={10} autoComplete="new-password" className={inputClass} />}</Field>
          {password.error && <Notice tone="error">{password.error}</Notice>}
          <div><Button type="submit" busy={password.busy}>Change password</Button></div>
        </form>
      </Section>
    </Page>
  );
}

function Sound() {
  const saved = useSyncExternalStore(never, soundOn, () => true);
  const [changed, setChanged] = useState<boolean | null>(null);
  return (
    <Switch
      label="Play a sound for new messages"
      hint="On this device only."
      checked={changed ?? saved}
      onChange={(on) => {
        setChanged(on);
        try {
          localStorage.setItem("vc-sound", on ? "on" : "off");
        } catch {}
      }}
    />
  );
}

function BrowserNotifications() {
  const initial = useSyncExternalStore(never, () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission), () => "default");
  const [asked, setAsked] = useState<string | null>(null);
  const state = asked ?? initial;
  return (
    <div>
      <p className="font-semibold">Browser notifications</p>
      {state === "default" ? (
        <>
          <p className="mb-2 text-sm text-muted">Get a pop-up when a visitor writes while you&apos;re in another tab or app.</p>
          <Button variant="quiet" small onClick={() => void Notification.requestPermission().then(setAsked)}>Turn on notifications</Button>
        </>
      ) : (
        <p className="text-sm text-muted">{{ granted: "On for this browser, while ValidChat is open in a tab.", denied: "Blocked. Allow notifications for this site in your browser's settings." }[state] ?? "This browser doesn't support them."}</p>
      )}
    </div>
  );
}
