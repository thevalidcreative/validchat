import "./frame.css";
import { render } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { readableOn } from "../../lib/color";
import { linkify, parseArticle, type Inline } from "../../lib/richtext";
import type { FileDto, MessageDto } from "../../lib/types";
import { fill, pickLanguage, strings, type Strings } from "../i18n";
import { ApiFailure, ChatClient, type State } from "./client";
import { Back, Clip, Close, Dots, File as FileIcon, Send, Star } from "./icons";

const client = new ChatClient();
const ACCEPT = ".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx";
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function useClient(): State {
  const [state, setState] = useState(client.state);
  useLayoutEffect(() => {
    setState(client.state);
    return client.subscribe(() => setState(client.state));
  }, []);
  return state;
}

function Text({ parts, t }: { parts: Inline[]; t: Strings }) {
  return (
    <>
      {parts.map((p, i) =>
        p.href ? (
          <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow">
            {p.text}
            <span class="sr">({t.newTab})</span>
          </a>
        ) : p.bold ? (
          <strong key={i}>{p.text}</strong>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

function Files({ files, t }: { files: FileDto[]; t: Strings }) {
  return (
    <>
      {files.map((f) =>
        f.mime.startsWith("image/") ? (
          <a key={f.id} class="image" href={f.url} target="_blank" rel="noopener noreferrer">
            <img src={f.url} alt={f.name} />
            <span class="sr">({t.newTab})</span>
          </a>
        ) : (
          <a key={f.id} class="file" href={f.url} download={f.name}>
            <FileIcon />
            <span>{f.name}</span>
            <small>{f.size < 1024 * 1024 ? `${Math.ceil(f.size / 1024)} KB` : `${(f.size / 1048576).toFixed(1)} MB`}</small>
          </a>
        ),
      )}
    </>
  );
}

function App() {
  const s = useClient();
  const [tab, setTab] = useState<"chat" | "help">("chat");
  const [menu, setMenu] = useState(false);
  const language = pickLanguage(s.config?.language ?? "auto", navigator.languages ?? []);
  const t = strings(language);
  // "en-GB" rather than "en", so times read the way the visitor expects.
  const locale = (navigator.languages ?? []).find((l) => l.toLowerCase().startsWith(language)) ?? language;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    if (!s.config) return;
    root.dataset.theme = s.config.theme;
    root.style.setProperty("--accent", s.config.color);
    root.style.setProperty("--on-accent", readableOn(s.config.color));
  }, [language, s.config]);
  useEffect(() => client.setReading(tab === "chat"), [tab]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (menu) setMenu(false);
      else client.close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const { status, opensAt } = s.availability;
  const when = opensAt && new Intl.DateTimeFormat(locale, { weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date(opensAt));
  const line = status === "online" ? t.online : status === "away" ? t.away : when ? `${t.closed}. ${fill(t.opens, { time: when })}` : t.closed;

  return (
    <main class="app">
      <header>
        <div class="bar">
          <div class="who">
            <h1>{s.config?.title ?? "\u00a0"}</h1>
            {s.phase === "ready" && (
              <p>
                <i class={`dot ${status}`} />
                {line}
              </p>
            )}
          </div>
          {s.phase === "ready" && s.conversation && (
            <button type="button" class="icon" aria-label={t.menu} aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <Dots />
            </button>
          )}
          <button type="button" class="icon" aria-label={t.close} onClick={client.close}>
            <Close />
          </button>
        </div>
        {s.hasArticles && s.phase === "ready" && (
          <nav>
            <button type="button" aria-current={tab === "chat"} onClick={() => setTab("chat")}>
              {t.chat}
            </button>
            <button type="button" aria-current={tab === "help"} onClick={() => setTab("help")}>
              {t.help}
            </button>
          </nav>
        )}
      </header>
      {menu && <DeletePanel t={t} done={() => setMenu(false)} />}
      {s.phase === "loading" && (
        <div class="center" role="status">
          <span class="spinner" />
          <span class="sr">{t.loading}</span>
        </div>
      )}
      {s.phase === "error" && (
        <div class="center" role="alert">
          <p>{t.error}</p>
          <button type="button" class="primary" onClick={() => void client.reset()}>
            {t.retry}
          </button>
        </div>
      )}
      {s.phase === "erased" && (
        <div class="center" role="status">
          <p>{t.deleted}</p>
          <button type="button" class="primary" onClick={() => void client.reset()}>
            {t.startNew}
          </button>
        </div>
      )}
      {s.phase === "ready" && (tab === "chat" ? <Chat s={s} t={t} locale={locale} /> : <Help t={t} />)}
    </main>
  );
}

function DeletePanel({ t, done }: { t: Strings; done: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), [confirm]);
  const erase = () => client.erase().then(done, (e: Error) => setError(e.message));
  return (
    <div class="sheet">
      {confirm ? (
        <>
          <p>{t.deleteConfirm}</p>
          <div class="row">
            <button type="button" ref={first} onClick={done}>{t.cancel}</button>
            <button type="button" class="danger" onClick={erase}>{t.deleteYes}</button>
          </div>
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <button type="button" ref={first} class="plain" onClick={() => setConfirm(true)}>{t.deleteData}</button>
      )}
    </div>
  );
}

function Chat({ s, t, locale }: { s: State; t: Strings; locale: string }) {
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const config = s.config!;
  const closed = s.availability.status === "closed";
  const messages = useMemo(() => (s.startNew ? [] : s.messages), [s.startNew, s.messages]);
  const resolved = Boolean(s.conversation?.resolved) && !s.startNew;
  const time = useMemo(() => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }), [locale]);
  const day = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }), [locale]);

  // Follow new messages unless the person has scrolled up to read.
  useLayoutEffect(() => {
    if (stick.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, s.outbox, s.typing, resolved]);

  const older = async () => {
    const el = log.current!;
    const from = el.scrollHeight;
    await client.loadOlder().catch(() => {});
    requestAnimationFrame(() => (el.scrollTop += el.scrollHeight - from));
  };

  if (config.requireConsent && !s.visitor.consented && !s.preview) return <Consent t={t} url={config.privacyUrl} />;

  const mustAsk = !s.visitor.email && (config.askContact === "required" || closed);
  const mayAsk = !s.visitor.email && (config.askContact === "optional" || (config.askContact === "no" && s.availability.status === "away"));
  const started = messages.length > 0 || s.outbox.length > 0;
  const lastMine = messages.findLast((m) => m.from === "visitor");

  return (
    <>
      <div
        class="log"
        ref={log}
        role="log"
        aria-label={t.chat}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        onLoadCapture={() => stick.current && log.current && (log.current.scrollTop = log.current.scrollHeight)}
      >
        {s.more && !s.startNew && (
          <button type="button" class="link" onClick={older}>{t.older}</button>
        )}
        <div class="msg agent">
          <div class="bubble">{closed ? config.awayMessage || t.awayDefault : config.greeting || t.greeting}</div>
        </div>
        {s.preview && (
          <>
            <div class="msg visitor"><div class="bubble">…</div></div>
          </>
        )}
        {messages.map((m, i) => {
          const date = new Date(m.at);
          const newDay = date.toDateString() !== (messages[i - 1] ? new Date(messages[i - 1].at) : new Date()).toDateString();
          return (
            <>
              {newDay && <p class="day" key={`d${m.id}`}>{day.format(date)}</p>}
              <Message key={m.id} m={m} t={t} time={time.format(date)} first={messages[i - 1]?.author !== m.author || messages[i - 1]?.from !== m.from}>
                {m === lastMine && !s.outbox.length && <span class="state">{s.conversation!.agentReadSeq >= m.seq ? t.seen : t.sent}</span>}
              </Message>
            </>
          );
        })}
        {s.outbox.map((item) => (
          <div class="msg visitor" key={item.clientId}>
            <div class="bubble pending">{item.body || item.fileNames?.join(", ")}</div>
            {item.failed ? (
              <div class="meta failed" role="alert">
                <span>{t.failed}: {item.failed}</span>
                <button type="button" onClick={() => client.retry(item.clientId)}>{t.retry}</button>
                <button type="button" onClick={() => client.discard(item.clientId)}>{t.discard}</button>
              </div>
            ) : (
              <div class="meta">{t.sending}</div>
            )}
          </div>
        ))}
        {s.typing && (
          <div class="typing">
            <span class="dots"><i /><i /><i /></span> {s.typing.name ? fill(t.typing, { name: s.typing.name }) : t.typingAnon}
          </div>
        )}
        {started && mayAsk && !mustAsk && <ContactCard t={t} />}
        {resolved && <Resolved s={s} t={t} />}
      </div>
      {!s.connected && !s.preview && <Offline t={t} />}
      <Composer s={s} t={t} mustAsk={mustAsk} />
    </>
  );
}

/** Waits a moment, so a page load or quick blip doesn't flash a warning. */
function Offline({ t }: { t: Strings }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return show ? <p class="offline" role="status">{t.reconnecting}</p> : null;
}

function Message({ m, t, time, first, children }: { m: MessageDto; t: Strings; time: string; first: boolean; children?: preact.ComponentChildren }) {
  return (
    <div class={`msg ${m.from}`}>
      {m.from === "agent" && first && <span class="author">{m.author ?? t.team}</span>}
      {m.from === "visitor" && <span class="sr">{t.you}</span>}
      {m.body && (
        <div class="bubble">
          <Text parts={linkify(m.body)} t={t} />
        </div>
      )}
      <Files files={m.files} t={t} />
      <div class="meta">
        <time dateTime={m.at}>{time}</time>
        {children}
      </div>
    </div>
  );
}

function Consent({ t, url }: { t: Strings; url: string }) {
  const [error, setError] = useState("");
  return (
    <div class="center">
      <p>{t.consent}</p>
      {url && (
        <p>
          <a href={url} target="_blank" rel="noopener noreferrer">
            {t.privacy}<span class="sr"> ({t.newTab})</span>
          </a>
        </p>
      )}
      <button type="button" class="primary" onClick={() => client.identify({ consent: true }).catch((e: Error) => setError(e.message))}>{t.accept}</button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function ContactCard({ t }: { t: Strings }) {
  const [hidden, setHidden] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  if (hidden) return null;
  const save = (e: Event) => {
    e.preventDefault();
    if (!validEmail(email.trim())) return setError(t.badEmail);
    client.identify({ email: email.trim(), name: name.trim() || undefined }).catch((err: Error) => setError(err.message));
  };
  return (
    <form class="card" onSubmit={save} noValidate>
      <p>{t.emailWhy}</p>
      <input aria-label={`${t.name} (${t.optional})`} placeholder={`${t.name} (${t.optional})`} autoComplete="name" maxLength={80} value={name} onInput={(e) => setName(e.currentTarget.value)} />
      <input type="email" aria-label={t.email} placeholder={t.email} autoComplete="email" value={email} aria-invalid={Boolean(error)} onInput={(e) => setEmail(e.currentTarget.value)} />
      {error && <p class="error" role="alert">{error}</p>}
      <div class="row">
        <button type="button" onClick={() => setHidden(true)}>{t.skip}</button>
        <button class="primary">{t.save}</button>
      </div>
    </form>
  );
}

function Resolved({ s, t }: { s: State; t: Strings }) {
  const [comment, setComment] = useState("");
  const [thanked, setThanked] = useState(false);
  const [error, setError] = useState("");
  const rating = s.conversation!.rating;
  const rate = (n: number, text?: string) =>
    client.rate(n, text).then(() => text && setThanked(true), (e: Error) => setError(e.message));
  return (
    <div class="card">
      <p>{t.resolved}</p>
      <fieldset>
        <legend>{rating ? t.thanks : t.rate}</legend>
        <div class="stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} aria-label={fill(t.rateStar, { n })} aria-pressed={rating === n} onClick={() => rate(n)}>
              <Star on={n <= (rating ?? 0)} />
            </button>
          ))}
        </div>
      </fieldset>
      {rating && !thanked && (
        <form class="row" onSubmit={(e) => (e.preventDefault(), comment.trim() && rate(rating, comment.trim()))}>
          <input aria-label={t.rateComment} placeholder={t.rateComment} maxLength={1000} value={comment} onInput={(e) => setComment(e.currentTarget.value)} />
          <button class="primary">{t.send}</button>
        </form>
      )}
      {error && <p class="error" role="alert">{error}</p>}
      <button type="button" class="link" onClick={() => client.beginNew()}>{t.startNew}</button>
    </div>
  );
}

function Composer({ s, t, mustAsk }: { s: State; t: Strings; mustAsk: boolean }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<FileDto[]>([]);
  const [uploading, setUploading] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const el = input.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
  }, [text]);

  const submit = async (e?: Event) => {
    e?.preventDefault();
    const body = text.trim();
    if ((!body && !files.length) || uploading || s.preview) return;
    setError("");
    if (mustAsk) {
      if (!validEmail(email.trim())) return setError(t.badEmail);
      try {
        await client.identify({ email: email.trim(), name: name.trim() || undefined });
      } catch (err) {
        return setError((err as Error).message);
      }
    }
    client.send(body, files);
    setText("");
    setFiles([]);
    input.current?.focus();
  };

  const add = async (list: FileList | File[] | null) => {
    setError("");
    for (const file of Array.from(list ?? []).slice(0, 5 - files.length)) {
      setUploading((n) => n + 1);
      try {
        const saved = await client.upload(file);
        setFiles((f) => [...f, saved]);
      } catch (err) {
        setError(err instanceof ApiFailure ? err.message : t.failed);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  return (
    <form class="composer" onSubmit={submit} noValidate>
      {mustAsk && (
        <div class="contact">
          <input aria-label={`${t.name} (${t.optional})`} placeholder={`${t.name} (${t.optional})`} autoComplete="name" maxLength={80} value={name} onInput={(e) => setName(e.currentTarget.value)} />
          <input type="email" required aria-label={t.email} placeholder={t.email} autoComplete="email" value={email} aria-invalid={error === t.badEmail} onInput={(e) => setEmail(e.currentTarget.value)} />
        </div>
      )}
      {error && <p class="error" role="alert">{error}</p>}
      {(files.length > 0 || uploading > 0) && (
        <ul class="chips">
          {files.map((f) => (
            <li key={f.id}>
              <span>{f.name}</span>
              <button type="button" aria-label={fill(t.removeFile, { name: f.name })} onClick={() => setFiles(files.filter((x) => x !== f))}><Close /></button>
            </li>
          ))}
          {uploading > 0 && <li><span class="spinner small" /></li>}
        </ul>
      )}
      <div class="entry">
        <button type="button" class="icon" aria-label={t.attach} disabled={s.preview} onClick={() => picker.current!.click()}><Clip /></button>
        <input ref={picker} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { void add(e.currentTarget.files); e.currentTarget.value = ""; }} />
        <textarea
          ref={input}
          rows={1}
          maxLength={5000}
          aria-label={t.write}
          placeholder={t.write}
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value);
            client.typing(Boolean(e.currentTarget.value.trim()));
          }}
          onBlur={() => client.typing(false)}
          onPaste={(e) => e.clipboardData?.files.length && (e.preventDefault(), void add(e.clipboardData.files))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <button class="send" aria-label={t.send} disabled={(!text.trim() && !files.length) || uploading > 0}><Send /></button>
      </div>
    </form>
  );
}

function Help({ t }: { t: Strings }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ id: string; title: string; body: string }[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  useEffect(() => {
    const id = ++latest.current;
    const timer = setTimeout(
      () =>
        client.articles(q).then(
          (r) => id === latest.current && (setList(r.articles), setFailed(false)),
          () => id === latest.current && setFailed(true),
        ),
      q ? 200 : 0,
    );
    return () => clearTimeout(timer);
  }, [q]);
  const article = list?.find((a) => a.id === open);
  if (article) {
    return (
      <article class="help">
        <button type="button" class="link" onClick={() => setOpen(null)}><Back /> {t.back}</button>
        <h2>{article.title}</h2>
        {parseArticle(article.body).map((b, i) => {
          if ("items" in b) {
            const List = b.type;
            return <List key={i}>{b.items.map((item, j) => <li key={j}><Text parts={item} t={t} /></li>)}</List>;
          }
          return b.type === "h" ? <h3 key={i}><Text parts={b.inlines} t={t} /></h3> : <p key={i}><Text parts={b.inlines} t={t} /></p>;
        })}
      </article>
    );
  }
  return (
    <div class="help">
      <input type="search" aria-label={t.search} placeholder={t.search} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      {failed && <p role="alert">{t.error}</p>}
      {!list && !failed && <div class="center"><span class="spinner" /></div>}
      {list && !list.length && <p role="status">{t.noArticles}</p>}
      <ul>
        {list?.map((a) => (
          <li key={a.id}><button type="button" onClick={() => setOpen(a.id)}>{a.title}</button></li>
        ))}
      </ul>
    </div>
  );
}

render(<App />, document.getElementById("app")!);
