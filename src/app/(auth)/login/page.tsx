import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/ui/AuthForm";
import { signupMode } from "@/lib/env";

export const metadata: Metadata = { title: "Log in" };
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AuthForm
      title="Log in"
      endpoint="auth/login"
      next="/dashboard/inbox"
      submit="Log in"
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "username" },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      footer={
        <p className="flex flex-wrap justify-between gap-3">
          <Link href="/forgot" className="underline">Forgot your password?</Link>
          {signupMode() !== "closed" && <Link href="/signup" className="underline">Create an account</Link>}
        </p>
      }
    />
  );
}
