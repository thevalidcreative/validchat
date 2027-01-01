import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/ui/AuthForm";
import { findLink } from "@/lib/accounts";
import { ApiError } from "@/lib/http";

export const metadata: Metadata = { title: "Join your team", referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = String((await searchParams).token ?? "");
  const link = await findLink("invite", token).catch((e) => {
    if (e instanceof ApiError) return null;
    throw e;
  });
  if (!link) {
    return (
      <>
        <h1 className="text-3xl">This invite no longer works</h1>
        <p className="mt-2 mb-6 text-muted">It has expired or was already used. Ask whoever sent it for a new one.</p>
        <Link href="/login" className="underline">Go to log in</Link>
      </>
    );
  }
  return (
    <AuthForm
      title={`Join ${link.company.name}`}
      intro={<>Your account will use <strong>{link.email}</strong>.</>}
      endpoint="auth/invite"
      extra={{ token }}
      next="/dashboard/inbox"
      submit="Join the team"
      fields={[
        { name: "name", label: "Your name", autoComplete: "name", hint: "Customers see this next to your replies." },
        { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." },
      ]}
    />
  );
}
