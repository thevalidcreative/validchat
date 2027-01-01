import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { signupMode } from "@/lib/env";
import { buttonClass } from "@/ui/classes";
import { Logo } from "@/ui/Logo";
import { ThemePicker } from "@/ui/ThemePicker";
import inboxDark from "../../public/screenshots/inbox-dark.png";
import inboxLight from "../../public/screenshots/inbox-light.png";
import phone from "../../public/screenshots/widget-phone.png";
import widgetEditor from "../../public/screenshots/widget-editor.png";

export const metadata: Metadata = { title: { absolute: "ValidChat: live chat for small businesses" } };
export const dynamic = "force-dynamic"; // The sign-up button depends on this server's settings.

const REPO = "https://github.com/thevalidcreative/validchat";

const ANSWERS = [
  ["What does it do to my site's speed?", "The script you paste is under 5 KB compressed and loads after your page. The chat window itself loads only when someone opens it, or comes back to a chat they already started."],
  ["What happens when nobody is around?", "You set office hours and a time zone. Outside them the chat says when you're back and asks for an email address. The message waits in your inbox, and your reply is emailed if the server has an email account set up."],
  ["Does it work on any website?", "It works wherever you can paste a script tag. You list the domains it may run on, and it refuses to open anywhere else."],
  ["Where are the chats kept?", "In the PostgreSQL database of whoever runs this server. Nothing goes to anyone else unless you add a webhook, turn on email, or turn on AI suggestions."],
  ["Is there a phone app?", "No. The dashboard works in a phone's browser, and can play a sound or show a browser notification while it's open."],
];

export default function Home() {
  const open = signupMode() !== "closed";
  const start = open ? <Link href="/signup" className={buttonClass()}>Create an account</Link> : <Link href="/login" className={buttonClass()}>Log in</Link>;
  return (
    <>
      <div className="awning" aria-hidden="true" />
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
        <Logo />
        <nav aria-label="Account" className="flex items-center gap-2">
          <a href={REPO} className={buttonClass("plain", true)}>Source code</a>
          <Link href="/login" className={buttonClass("quiet", true)}>Log in</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-5 pt-10 md:pt-16">
          <h1 className="max-w-[17ch] text-[clamp(2.6rem,7vw,5.25rem)] leading-[0.98] tracking-tight">Someone&apos;s at the counter. Say hello.</h1>
          <p className="mt-6 max-w-[54ch] text-lg text-muted">ValidChat puts a chat window on your website and every question in one shared inbox. It&apos;s made for shops, studios and small teams, and it runs on a server you choose.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {start}
            <a href="#how" className={buttonClass("quiet")}>See how it works</a>
          </div>
          <div className="relative mt-14 max-md:hidden md:pr-28">
            <Image src={inboxLight} alt="The shared inbox: a list of chats, the open conversation with a private note, and the visitor's details." priority sizes="(min-width: 1150px) 1000px, 100vw" className="w-full rounded-xl border border-line shadow-2xl dark:hidden" />
            <Image src={inboxDark} alt="The shared inbox in the dark theme." sizes="(min-width: 1150px) 1000px, 100vw" className="hidden w-full rounded-xl border border-line shadow-2xl dark:block" />
            <Image src={phone} alt="The same conversation in the chat window on a visitor's phone." sizes="230px" className="absolute right-0 -bottom-12 w-[15rem] rounded-[1.75rem] border-[6px] border-[#14231f] shadow-2xl" />
          </div>
          <Image src={phone} alt="A customer and the shop talking in the chat window on a phone." sizes="280px" className="mx-auto mt-12 w-[17.5rem] rounded-[1.75rem] border-[6px] border-[#14231f] shadow-2xl md:hidden" />
          <p className="mt-3 text-sm text-muted max-md:mt-5 max-md:text-center md:max-w-[60%]">Real screens with a made-up shop.</p>
        </section>

        <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-24 md:py-32">
          <h2 className="text-4xl">Open in three steps</h2>
          <ol className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {[
              ["List your website", "Name the domain the chat may appear on. Your site key is useless anywhere else."],
              ["Paste one line", "Add the script tag to your site's footer. The setup page tells you as soon as it sees a visit."],
              ["Answer", "Messages arrive live. You see who's typing, what page they're on, and whether they've read your reply."],
            ].map(([title, text], i) => (
              <li key={title} className="border-t-4 border-lamp pt-4">
                <h3 className="text-xl">{i + 1}. {title}</h3>
                <p className="mt-2 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-[#0f5c4a] text-white">
          <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-5 py-20 md:grid-cols-2 md:py-28">
            <div>
              <h2 className="text-4xl">For the people asking</h2>
              <ul className="mt-6 grid gap-4">
                <Point title="Nothing gets lost">If the connection drops, messages wait and send themselves, once and in order.</Point>
                <Point title="They can come back">The chat is still there on the next page, and for 30 days in the same browser.</Point>
                <Point title="Answers at any hour">Your help articles can be searched inside the chat window.</Point>
                <Point title="In their language">English, Spanish, French, German and Portuguese, picked from their browser.</Point>
                <Point title="In control of their details">You can ask for consent first. Visitors can delete their own chat.</Point>
              </ul>
            </div>
            <div>
              <h2 className="text-4xl">For the people answering</h2>
              <ul className="mt-6 grid gap-4">
                <Point title="One inbox, clear owners">Assign chats, tag them, search them, and leave notes only the team can read.</Point>
                <Point title="Less typing">Type / to drop in a saved reply, with the customer&apos;s name filled in.</Point>
                <Point title="Photos and files">Both sides can send images, PDFs and documents up to 4 MB.</Point>
                <Point title="Know how it&apos;s going">See chats per day, how fast you answer, and the ratings visitors leave.</Point>
                <Point title="Your data, your way">Export everything, send events to other tools with signed webhooks, or delete old chats on a schedule.</Point>
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 md:grid-cols-[1fr_1.35fr] md:py-32">
          <div>
            <h2 className="text-4xl">It should look like yours</h2>
            <p className="mt-4 text-muted">Change the colour, the words, the side of the page and the language, and watch the real chat window update as you go. Text on your colour switches between black and white to stay readable.</p>
          </div>
          <Image src={widgetEditor} alt="The widget editor, with settings on the left and a live preview on the right." sizes="(min-width: 768px) 620px, 100vw" className="w-full rounded-xl border border-line shadow-xl" />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24">
          <h2 className="text-4xl">Before you ask</h2>
          <dl className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {ANSWERS.map(([q, a]) => <div key={q}><dt className="font-display text-lg font-bold">{q}</dt><dd className="mt-1.5 text-muted">{a}</dd></div>)}
          </dl>
          <div className="mt-12">{start}</div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-muted">
          <p>ValidChat is open source under the MIT licence. <a href={REPO} className="underline">Run your own copy</a>.</p>
          <ThemePicker />
        </div>
      </footer>
    </>
  );
}

function Point({ title, children }: { title: string; children: React.ReactNode }) {
  return <li><h3 className="text-lg">{title}</h3><p className="opacity-90">{children}</p></li>;
}
