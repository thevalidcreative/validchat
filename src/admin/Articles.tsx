"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { parseArticle } from "@/lib/richtext";
import { fullDate } from "@/inbox/format";
import { api } from "@/ui/api";
import { Button, Confirm, cx, Empty, Field, inputClass, Load, Notice, PageHeader, Switch, useSubmit, useToast } from "@/ui/kit";
import { RichText } from "@/ui/RichText";
import { Page } from "./Page";

type Article = { id: string; title: string; body: string; published: boolean; updatedAt: string };

export function Articles() {
  const query = useQuery({ queryKey: ["articles"], queryFn: () => api<{ articles: Article[] }>("articles") });
  const [editing, setEditing] = useState<Article | "new" | null>(null);
  const add = <Button onClick={() => setEditing("new")}>New article</Button>;
  if (editing) return <Page><Editor article={editing === "new" ? null : editing} onClose={() => setEditing(null)} /></Page>;
  return (
    <Page>
      <PageHeader title="Help articles" actions={query.data?.articles.length ? add : null}>
        Visitors can search published articles inside the chat window, even when nobody is around.
      </PageHeader>
      <Load query={query}>
        {({ articles }) =>
          articles.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-card">
              {articles.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => setEditing(a)} className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 p-4 text-left hover:bg-soft">
                    <span className="min-w-48 flex-1 font-semibold [overflow-wrap:anywhere]">{a.title}</span>
                    <span className={cx("text-sm", a.published ? "font-semibold text-brand" : "text-muted")}>{a.published ? "Published" : "Draft"}</span>
                    <span className="text-sm text-muted">Edited {fullDate(a.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No help articles yet" action={add}>Start with the question you get asked most. The Help tab appears in your widget once one is published.</Empty>
          )
        }
      </Load>
    </Page>
  );
}

function Editor({ article, onClose }: { article: Article | null; onClose: () => void }) {
  const queries = useQueryClient();
  const toast = useToast();
  const { busy, error, run } = useSubmit();
  const [title, setTitle] = useState(article?.title ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [published, setPublished] = useState(article?.published ?? true);
  const [deleting, setDeleting] = useState(false);
  const dirty = title !== (article?.title ?? "") || body !== (article?.body ?? "") || (article !== null && published !== article.published);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const refresh = () => queries.invalidateQueries({ queryKey: ["articles"] });
  return (
    <>
      <PageHeader title={article ? "Edit article" : "New article"} />
      <form
        className="grid gap-8 lg:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const json = { title, body, published };
          if (await run(() => api(article ? `articles/${article.id}` : "articles", { method: article ? "PATCH" : "POST", json }))) {
            await refresh();
            toast(published ? "Article published" : "Draft saved");
            onClose();
          }
        }}
      >
        <div className="grid content-start gap-5">
          <Field label="Title">{(p) => <input {...p} required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />}</Field>
          <Field label="Article" hint="# heading, - list item, 1. numbered step, **bold**, [link text](https://example.com)">
            {(p) => <textarea {...p} rows={16} maxLength={20_000} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} />}
          </Field>
          <Switch label="Published" hint="Turn off to keep it as a draft only your team sees." checked={published} onChange={setPublished} />
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" busy={busy}>Save article</Button>
            <Button variant="quiet" onClick={onClose}>{dirty ? "Discard changes" : "Back"}</Button>
            {article && <Button variant="danger" className="ml-auto" onClick={() => setDeleting(true)}>Delete</Button>}
          </div>
        </div>
        <section aria-label="Preview" className="self-start rounded-xl border border-line bg-card p-6">
          <h2 className="text-xl [overflow-wrap:anywhere]">{title || "Untitled"}</h2>
          <div className="mt-3 grid gap-3 [overflow-wrap:anywhere]">
            {body.trim() ? parseArticle(body).map((b, i) =>
              b.type === "ul" || b.type === "ol" ? (
                <b.type key={i} className={cx("grid gap-1 pl-5", b.type === "ul" ? "list-disc" : "list-decimal")}>{b.items.map((item, j) => <li key={j}><RichText parts={item} /></li>)}</b.type>
              ) : b.type === "h" ? (
                <h3 key={i} className="mt-2 text-lg"><RichText parts={b.inlines} /></h3>
              ) : "inlines" in b && <p key={i}><RichText parts={b.inlines} /></p>,
            ) : <p className="text-muted">The article shows here as you write.</p>}
          </div>
        </section>
      </form>
      {deleting && article && (
        <Confirm title="Delete this article?" action="Delete article" onClose={() => setDeleting(false)} onConfirm={async () => {
          await api(`articles/${article.id}`, { method: "DELETE" });
          await refresh();
          onClose();
        }}>
          Visitors can no longer find it. This can&apos;t be undone.
        </Confirm>
      )}
    </>
  );
}
