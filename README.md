# ValidChat

Live chat for small business websites. Paste one line of code into your site, and your team answers visitors from a shared inbox. You host it yourself, so there are no per-seat or per-conversation fees and your customers' messages stay in your own database.

![The shared inbox with an open conversation](public/screenshots/inbox-light.png)

| On a phone | Widget editor |
| --- | --- |
| <img src="public/screenshots/widget-phone.png" alt="The chat window on a phone" width="260"> | ![Changing the widget's look with a live preview](public/screenshots/widget-editor.png) |

The screenshots show the real app with an invented shop.

## What it does

**For visitors**
- A chat button that loads about 3 KB (gzipped) with the page. The chat itself (about 32 KB) loads when someone opens it or has an earlier chat.
- Typing indicator, "Sent / Delivered / Seen" marks, pictures and files up to 4 MB.
- Messages written offline are kept and sent once, in order, when the connection returns.
- Help articles they can search, and a 1–5 rating when a chat is closed.
- English, Spanish, French, German and Portuguese, chosen from the browser or fixed by you.
- They can delete their chat and details themselves. You can ask for consent first.

**For the team**
- A shared inbox: assign, mark open, waiting or closed, tag, search, and leave private notes.
- Saved replies: type `/` and a shortcut. `{name}` and `{agent}` are filled in.
- Owner, admin and agent roles, invite links, and an "available" switch.
- Office hours in your time zone. When you're closed or away, the widget says so and asks for an email address.
- Desktop notifications and sound, and emails about missed chats.
- Reports: chats per day, typical first reply, unanswered chats, ratings, replies per person.
- CSV and JSON export, signed webhooks, and automatic deletion of old chats.
- Optional AI drafts from your help articles. A person always edits and sends them. Off until you add a key.

Light and dark themes, keyboard use and phones are supported throughout.

**What it doesn't do:** no mobile app, no email, WhatsApp or social inboxes, no chatbot that answers on its own, and no visitor tracking beyond the page they're on. See the [roadmap](docs/ROADMAP.md).

## Run it on your computer

You need Node.js 22.13 or newer and PostgreSQL 14 or newer.

```bash
npm install
cp .env.example .env        # fill in the "Required" part
npm run db:deploy           # creates the tables
npm run dev                 # http://localhost:3000
```

Create an account, open **Widget**, add `localhost` to the list of sites, and paste the snippet into any page served from `localhost`.

Or with Docker, database included:

```bash
echo "APP_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build
```

## Host it

ValidChat is **one Node.js process that keeps running**: it serves the site, holds live connections and does background work such as email and webhooks. Use a host that runs a server or a Docker image: Railway, Render, Fly.io, or your own machine. **Don't deploy it to Vercel or another serverless host:** background work needs the process to stay up.

1. Create a PostgreSQL database.
2. Set `DATABASE_URL`, `DIRECT_URL`, `APP_SECRET` and `PUBLIC_BASE_URL`. Also set `TRUST_PROXY=1` if the host puts a proxy in front of the app (most do), and `SIGNUP_MODE=first` if the server is only for your business.
3. With the `Dockerfile`, deploy; the image updates the database when it starts. Without it:
   ```bash
   npm ci && npm run build && npm run db:deploy
   npm start
   ```
4. Serve it over HTTPS and let WebSockets through. If they're blocked, chats still work by checking every few seconds.

`GET /api/health` answers 200 when the app and database are fine. To run several copies, set `REALTIME_ADAPTER=postgres`. Every setting is explained in [`.env.example`](.env.example).

**Upgrading from the first version:** `npm run db:deploy` keeps your existing companies, agents, conversations and messages. Back up first, as with any upgrade. `JWT_SECRET` and `WS_JWT_SECRET` still work in place of `APP_SECRET`, but must be 32 characters or longer.

**Locked out with no email set up?** An admin can make a reset link under **Team**. If nobody can log in, run `npm run reset-password -- you@example.com` on the server, after a build. It prints a new password.

## Put it on a website

The dashboard shows your snippet under **Widget**. It looks like this, just before `</body>`:

```html
<script async src="https://chat.example.com/widget.js" data-key="YOUR-KEY"></script>
```

The key isn't a secret: the chat only opens on the sites you list. `example.com` covers itself and `www`, `*.example.com` covers every subdomain. The widget lives in its own frame, so your styles and its styles can't affect each other. If your site has a Content-Security-Policy, allow the chat server in `script-src`, `connect-src` and `frame-src`.

Open or close it from your own buttons with `ValidChat.open()` and `ValidChat.close()`.

## Webhooks

Each request has an `X-ValidChat-Signature: t=<time>,v1=<signature>` header. To check it, compute an HMAC-SHA256 of `<time>.<raw body>` with the webhook's secret and compare. Failed deliveries are tried up to five times with the same `X-ValidChat-Delivery`, so use that to ignore repeats.

## Privacy and AI

Suggestions are off by default. They need `ANTHROPIC_API_KEY` on the server **and** an admin to switch them on. Then, when an agent asks for a draft, recent messages from that chat and your published articles are sent to Anthropic. Private notes, and the visitor's saved name and email, are not (though anything a visitor typed into a message is). The default model requires 30-day data retention; set `AI_MODEL` to use another.

## Develop

```bash
npm run lint
npm run typecheck
TEST_DATABASE_URL=postgresql://... npm test          # needs an empty database with "test" in its name
npm run build && TEST_DATABASE_URL=... npm run test:e2e   # a visitor and an agent in real browsers
```

| Folder | What's in it |
| --- | --- |
| `server.ts`, `src/server` | The server: Next.js, live connections, background work |
| `src/app/api` | The API |
| `src/lib` | Shared rules: messages, accounts, visitor tokens, webhooks |
| `src/inbox`, `src/admin`, `src/ui` | The dashboard |
| `src/widget` | The script and chat window that run on customers' sites |
| `src/prisma` | Database schema and migrations |

Messages are saved over normal HTTP requests and numbered in order within a conversation. Live connections only announce changes, so a dropped connection never loses a message: the browser asks for everything after the last number it has.

## Licence

[MIT](LICENSE)

## Author

Made by The Valid Creative.

- This project: [validchat.thevalidcreative.com](https://validchat.thevalidcreative.com)
- Portfolio: [thevalidcreative.com](https://www.thevalidcreative.com)
- GitHub: [thevalidcreative](https://github.com/thevalidcreative)
- LinkedIn: [thevalidcreative](https://www.linkedin.com/in/thevalidcreative)
- X: [yovalidcreative](https://x.com/yovalidcreative)
