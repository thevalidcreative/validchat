import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/ui/Logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <div className="awning" aria-hidden="true" />
      <main className="mx-auto max-w-md px-5 py-10">
        <Link href="/" className="inline-block rounded"><Logo /></Link>
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
