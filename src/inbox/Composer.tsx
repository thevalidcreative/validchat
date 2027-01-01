"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUp, Paperclip, Sparkles, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { FileDto, VisitorDto } from "@/lib/types";
import { api } from "@/ui/api";
import { Button, cx, Spinner } from "@/ui/kit";
import { useLive, useMe } from "./live";

type Reply = { id: string; shortcut: string; body: string };
const ACCEPT = ".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx";

/** Drafts survive switching between chats. */
const drafts = new Map<string, string>();

export function Composer({ id, visitor, onSend }: { id: string; visitor: VisitorDto | null; onSend: (body: string, files: FileDto[], note: boolean) => void }) {
  const me = useMe();
  const live = useLive();
  const menuId = useId();
  const [text, setTextState] = useState(() => drafts.get(id) ?? "");
  const [note, setNote] = useState(false);
  const [files, setFiles] = useState<FileDto[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [active, setActive] = useState(0);
  const [menuClosed, setMenuClosed] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);
  const replies = useQuery({ queryKey: ["saved-replies"], queryFn: () => api<{ replies: Reply[] }>("saved-replies") });

  const setText = (value: string) => {
    setTextState(value);
    if (value) drafts.set(id, value);
    else drafts.delete(id);
  };

  // "/" at the start opens saved replies, matched by shortcut or content.
  const slash = text.match(/^\/([^\s]*)$/);
  const matches = slash ? (replies.data?.replies ?? []).filter((r) => r.shortcut.startsWith(slash[1].toLowerCase()) || (slash[1].length > 2 && r.body.toLowerCase().includes(slash[1].toLowerCase()))).slice(0, 8) : [];
  const menuOpen = Boolean(slash) && !menuClosed && matches.length > 0;
  const chosen = Math.min(active, matches.length - 1);

  useLayoutEffect(() => {
    const el = input.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  const typing = (on: boolean) => {
    const now = Date.now();
    if (on ? note || now - lastTyping.current < 2500 : !lastTyping.current) return;
    lastTyping.current = on ? now : 0;
    live.typing(id, on);
  };

  const insert = (reply: Reply) => {
    setText(reply.body.replaceAll("{name}", visitor?.name || "there").replaceAll("{agent}", me.name));
    setActive(0);
    input.current?.focus();
  };

  const submit = () => {
    if ((!text.trim() && !files.length) || uploading) return;
    typing(false);
    onSend(text.trim(), files, note);
    setText("");
    setFiles([]);
    setNote(false);
    input.current?.focus();
  };

  const add = async (list: FileList | null) => {
    setError("");
    for (const file of Array.from(list ?? []).slice(0, 5 - files.length)) {
      setUploading((n) => n + 1);
      await api<{ file: FileDto }>(`uploads?name=${encodeURIComponent(file.name)}`, { file }).then(
        (r) => setFiles((f) => [...f, r.file]),
        (e: Error) => setError(e.message),
      );
      setUploading((n) => n - 1);
    }
  };

  const suggest = async () => {
    setSuggesting(true);
    setError("");
    await api<{ suggestion: string }>(`conversations/${id}/suggest`, { method: "POST" }).then(
      (r) => (setNote(false), setText(r.suggestion), input.current?.focus()),
      (e: Error) => setError(e.message),
    );
    setSuggesting(false);
  };

  return (
    <form
      className="relative border-t border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {menuOpen && (
        <ul id={menuId} role="listbox" aria-label="Saved replies" className="absolute inset-x-3 bottom-full mb-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-xl">
          {matches.map((r, i) => (
            <li
              key={r.id}
              id={`${menuId}-${i}`}
              role="option"
              aria-selected={i === chosen}
              onMouseDown={(e) => (e.preventDefault(), insert(r))}
              className={cx("cursor-pointer rounded-lg px-3 py-2", i === chosen && "bg-soft")}
            >
              <span className="font-semibold">/{r.shortcut}</span>
              <span className="ml-2 text-muted">{r.body.slice(0, 90)}</span>
            </li>
          ))}
        </ul>
      )}
      <div role="group" aria-label="Message type" className="mb-2 flex gap-1 text-sm">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={note === value}
            onClick={() => (setNote(value), input.current?.focus())}
            className={cx("rounded-md px-2.5 py-1 font-semibold", note === value ? (value ? "bg-note" : "bg-soft") : "text-muted hover:bg-soft")}
          >
            {value ? "Private note" : "Reply"}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
      {(files.length > 0 || uploading > 0) && (
        <ul className="mb-2 flex flex-wrap gap-2 text-sm">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-1 rounded-md bg-soft py-1 pr-1 pl-2.5">
              {f.name}
              <button type="button" aria-label={`Remove ${f.name}`} className="rounded p-1" onClick={() => setFiles(files.filter((x) => x !== f))}><X size={14} /></button>
            </li>
          ))}
          {uploading > 0 && <li role="status" className="flex items-center gap-2"><Spinner /> Uploading</li>}
        </ul>
      )}
      <div className={cx("rounded-xl border border-field focus-within:border-brand", note ? "bg-note" : "bg-card")}>
        <textarea
          ref={input}
          rows={2}
          maxLength={5000}
          value={text}
          aria-label={note ? "Write a private note" : "Write a reply"}
          placeholder={note ? "Only your team sees this" : "Write a reply, or / for saved replies"}
          role="combobox"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          aria-activedescendant={menuOpen ? `${menuId}-${chosen}` : undefined}
          className="block w-full resize-none bg-transparent px-3 pt-2.5 outline-none"
          onChange={(e) => {
            setText(e.target.value);
            setMenuClosed(false);
            typing(Boolean(e.target.value.trim()) && !e.target.value.startsWith("/"));
          }}
          onBlur={() => typing(false)}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              void add(e.clipboardData.files);
            }
          }}
          onKeyDown={(e) => {
            if (menuOpen) {
              const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
              if (move) return e.preventDefault(), setActive((chosen + move + matches.length) % matches.length);
              if (e.key === "Enter" || e.key === "Tab") return e.preventDefault(), insert(matches[chosen]);
              if (e.key === "Escape") return e.preventDefault(), setMenuClosed(true);
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="flex items-center gap-1 p-1.5">
          <Button variant="plain" small aria-label="Attach a file" title="Attach a file" onClick={() => picker.current!.click()}><Paperclip size={18} aria-hidden="true" /></Button>
          <input ref={picker} type="file" hidden multiple accept={ACCEPT} onChange={(e) => (void add(e.target.files), (e.target.value = ""))} />
          {me.features.ai && !note && (
            <Button variant="plain" small busy={suggesting} onClick={suggest}>{!suggesting && <Sparkles size={17} aria-hidden="true" />} Suggest a reply</Button>
          )}
          <Button type="submit" small className="ml-auto" disabled={(!text.trim() && !files.length) || uploading > 0}>
            <ArrowUp size={17} aria-hidden="true" /> {note ? "Add note" : "Send"}
          </Button>
        </div>
      </div>
    </form>
  );
}
