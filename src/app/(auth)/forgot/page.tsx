import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/ui/AuthForm";
import { emailConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Reset your password" };
export const dynamic = "force-dynamic";

export default function Page() {
  const back = <Link href="/login" className="underline">Back to log in</Link>;
  if (!emailConfigured()) {
    return (
      <>
        <h1 className="text-3xl">Reset your password</h1>
        <p className="mt-2 mb-6 text-muted">This server isn&apos;t set up to send email. Ask an owner or admin on your team to create a reset link for you under Team.</p>
        {back}
      </>
    );
  }
  return (
    <AuthForm
      title="Reset your password"
      intro="We'll email you a link to choose a new one."
      endpoint="auth/forgot"
      submit="Send the link"
      done="If that email has an account, a link is on its way. It works for one hour."
      fields={[{ name: "email", label: "Email", type: "email", autoComplete: "username" }]}
      footer={back}
    />
  );
}
