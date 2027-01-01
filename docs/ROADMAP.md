# Roadmap

Written January 2027 after reading all the code, running it, and looking at what other live chat tools offer.

## What ValidChat is for

The README described a chat design. The code described something more useful: companies with an API key and allowed domains, agents, visitors, and a widget meant for other people's websites. So the direction is **customer support chat that a small business can add to its own site and host itself**.

## What the first version lacked

Found by running it against a local PostgreSQL database and embedding it in a test page.

| Area | What was wrong |
| --- | --- |
| It didn't run | The production build failed. `npm start` ran without the live chat server. The database routes crashed or used fields that didn't exist. The `/widget` page was missing. |
| Anyone could get in | One address handed out a valid agent token for any company, with no password. Another let anyone write into any conversation as anyone. |
| Weak secrets | With no secret set, tokens were signed with a well-known default word. |
| No real accounts | Login and setup were pictures of forms. The one route that could create a company was switched off in production. |
| Invented dashboard | Every number, chat and agent on screen was made up. The install snippet pointed at a domain the project doesn't have. |
| Unreliable messages | No order, no retry, no catching up after a lost connection. Every page view created an empty conversation. |
| Old dependencies | 36 known vulnerabilities, 3 of them critical. |
| No safety net | No tests and no automatic checks. |

## Other tools

Prices are as reported on the linked pages in January 2027. Sources sometimes disagree, so check before relying on them.

| Tool | What people pay | What people complain about |
| --- | --- | --- |
| Intercom | Seats reported at $19–39 a month, plus $0.99 per AI-resolved chat ([1](https://www.desk365.io/blog/best-live-chat-software/), [2](https://www.dragapp.com/blog/best-live-chat-software/)) | Bills that are hard to predict |
| Tidio | Free for 50 conversations a month, then $24.17 for 100, from $49.17 for 250 ([pricing](https://www.tidio.com/pricing/?locale=en)) | Price, and counting conversations ([review](https://www.eesel.ai/blog/tidio-reviews)) |
| Crisp | Flat price per workspace, reported at $45–295 a month; 2 seats free ([1](https://www.g2.com/products/crisp/pricing), [2](https://www.featurebase.app/blog/crisp-pricing)) | The jump between plans |
| tawk.to | Free; removing its branding reported at $19–29 a month ([1](https://www.capterra.com/p/167792/tawk-to/)) | Missed notifications and slow missed-chat emails ([1](https://apps.shopify.com/tawk-to/reviews?rating=2), [2](https://ca.trustpilot.com/review/tawk.to)) |
| Chatwoot | $19–99 per agent a month, or free to host yourself ([1](https://www.featurebase.app/blog/chatwoot-pricing), [2](https://chatwoot.com/pricing/self-hosted-plans)) | The work of running it ([review](https://dev.to/beton/chatwoot-pricing-teardown-2026-a7g)) |

What that suggests:

- **Speed of reply matters most.** In a [HubSpot survey](https://blog.hubspot.com/service/live-chat-consumer-behavior) of 100 people, 66% expected an answer within five minutes. In a [Leadferno survey](https://leadferno.com/blog/survey-response-times-for-text-messages-vs-live-chat-replies), 57% said they leave when chat is offline. Both companies sell related products.
- **Widget size is a selling point.** One competitor [reports](https://kk.wordpress.org/plugins/ghostchat/) about 1.1 MB for Intercom, 509 KB for Tidio, 462 KB for tawk.to and 267 KB for Crisp. I did not measure these. ValidChat's own files are about 35 KB gzipped in total, measured by `npm run build:widget`. How each tool counts may differ.
- **Simple to host** is the gap next to Chatwoot: one process and one PostgreSQL database.

## Built in this version, in order of value

1. **Messages that arrive**: saved first, numbered, sent once, caught up after a dropped connection. Nothing else matters without this.
2. **Real accounts and separation between businesses**, with visitor tokens that last an hour and work on one site.
3. **Shared inbox**: assign, status, tags, private notes, search. The daily tool.
4. **Away and office hours**, collecting an email address. Small teams are offline most of the week.
5. **Missed-chat and reply emails, notifications.** The biggest complaint about free tools.
6. **Typing, sent, delivered and seen marks, who is online.**
7. **Widget editor** with live preview, languages, placement and install check.
8. **Saved replies** with shortcuts.
9. **Team and roles** with invites.
10. **Files** with size and type limits.
11. **Help articles** in the widget, so some questions never become chats.
12. **Ratings and reports.**
13. **Privacy**: consent, erase, automatic deletion.
14. **Webhooks and export**, so nobody is locked in.
15. **AI drafts** a person approves. Optional, off by default.

## Next

1. **Reply to chats by email**, so a visitor can answer the email they get. Needs incoming mail.
2. **Phone notifications** when the dashboard is closed (web push).
3. **Files in object storage.** They are in PostgreSQL now, which is simple to host but makes the database grow.
4. **Two-step login** for the team.
5. **Automatic greetings** on chosen pages.
6. **More languages**, including right-to-left.
7. **More than one site per business**, each with its own look.

## Not planned

Chatbots that answer without a person, social media inboxes, and visitor recording. They add cost and privacy questions that a small shop didn't ask for.
