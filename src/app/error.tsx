"use client";

import { Button } from "@/ui/kit";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md px-5 py-24" role="alert">
      <h1 className="text-3xl">This page couldn&apos;t load</h1>
      <p className="mt-2 mb-6 text-muted">Your chats are safe. Try again, and if it keeps happening check the server log.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
