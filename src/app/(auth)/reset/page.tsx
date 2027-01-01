import type { Metadata } from "next";
import { AuthForm } from "@/ui/AuthForm";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <AuthForm
      title="Choose a new password"
      intro="You'll be logged out everywhere else."
      endpoint="auth/reset"
      extra={{ token: String((await searchParams).token ?? "") }}
      next="/dashboard/inbox"
      submit="Save and log in"
      fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." }]}
    />
  );
}
