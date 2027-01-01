"use client";

import { useState, type ReactNode } from "react";
import { Button, Field, inputClass, Notice, useSubmit } from "./kit";
import { api } from "./api";

export type AuthField = { name: string; label: string; type?: string; autoComplete?: string; hint?: string; optional?: boolean; placeholder?: string };

/** One form for every account page: fields in, JSON out, then on to `next`. */
export function AuthForm({ title, intro, fields, submit, endpoint, extra, next, done, footer }: {
  title: string;
  intro?: ReactNode;
  fields: AuthField[];
  submit: string;
  endpoint: string;
  extra?: Record<string, string>;
  next?: string;
  done?: string;
  footer?: ReactNode;
}) {
  const { busy, error, run } = useSubmit();
  const [finished, setFinished] = useState(false);
  if (finished && done) return <><h1 className="text-3xl">{title}</h1><p className="mt-3" role="status">{done}</p>{footer && <div className="mt-6">{footer}</div>}</>;
  return (
    <>
      <h1 className="text-3xl">{title}</h1>
      {intro && <div className="mt-2 text-muted">{intro}</div>}
      <form
        method="post"
        className="mt-6 grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = { ...Object.fromEntries(new FormData(e.currentTarget)), ...extra };
          if (await run(() => api(endpoint, { json: data }))) {
            if (next) window.location.assign(next);
            else setFinished(true);
          }
        }}
      >
        {fields.map((f) => (
          <Field key={f.name} label={f.optional ? `${f.label} (optional)` : f.label} hint={f.hint}>
            {(p) => <input {...p} name={f.name} type={f.type ?? "text"} autoComplete={f.autoComplete} placeholder={f.placeholder} required={!f.optional} className={inputClass} />}
          </Field>
        ))}
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" busy={busy}>{submit}</Button>
      </form>
      {footer && <div className="mt-6">{footer}</div>}
    </>
  );
}
