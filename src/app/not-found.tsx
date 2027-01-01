import Link from "next/link";
import { buttonClass } from "@/ui/classes";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-5 py-24">
      <h1 className="text-3xl">This page doesn&apos;t exist</h1>
      <p className="mt-2 mb-6 text-muted">The address may be old or mistyped.</p>
      <Link href="/" className={buttonClass()}>Go to the home page</Link>
    </main>
  );
}
