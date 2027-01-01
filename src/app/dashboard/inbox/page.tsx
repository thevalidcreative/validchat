import type { Metadata } from "next";
import { ConversationList } from "@/inbox/ConversationList";
import { Placeholder, Thread } from "@/inbox/Thread";

export const metadata: Metadata = { title: "Inbox" };

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const selected = typeof c === "string" && /^[\w-]{1,64}$/.test(c) ? c : null;
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] md:grid-cols-[20rem_minmax(0,1fr)]">
      <div className={`min-h-0 min-w-0 border-r border-line bg-card ${selected ? "max-md:hidden" : ""}`}><ConversationList selected={selected} /></div>
      <div className={`min-h-0 min-w-0 bg-card ${selected ? "" : "max-md:hidden"}`}>
        {selected ? <Thread key={selected} id={selected} /> : <Placeholder title="Pick a chat">Choose one from the list to read and answer it.</Placeholder>}
      </div>
    </div>
  );
}
