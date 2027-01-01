import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/ui/AuthForm";
import { signupMode } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const mode = signupMode();
  const login = <p>Already have an account? <Link href="/login" className="underline">Log in</Link></p>;
  if (mode === "closed" || (mode === "first" && (await prisma.company.count()) > 0)) {
    return (
      <>
        <h1 className="text-3xl">New accounts are closed</h1>
        <p className="mt-2 mb-6 text-muted">This server doesn&apos;t accept new businesses. To join a team, ask its owner for an invite.</p>
        {login}
      </>
    );
  }
  return (
    <AuthForm
      title="Create an account"
      intro="You'll be the owner, and can invite your team later."
      endpoint="auth/signup"
      next="/dashboard/widget"
      submit="Create account"
      fields={[
        { name: "name", label: "Your name", autoComplete: "name", hint: "Customers see this next to your replies." },
        { name: "company", label: "Business name", autoComplete: "organization" },
        { name: "domain", label: "Website", optional: true, placeholder: "example.com", hint: "The chat only works on sites you list. You can add this later." },
        { name: "email", label: "Email", type: "email", autoComplete: "username" },
        { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." },
      ]}
      footer={login}
    />
  );
}
