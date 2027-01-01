"use client";

import type { ReactNode } from "react";
import { useMe } from "@/inbox/live";
import { Page } from "./Page";
import { Empty } from "@/ui/kit";

/** Explains instead of showing forms that would be refused. The API enforces the same rule. */
export function AdminOnly({ children }: { children: ReactNode }) {
  if (useMe().role !== "AGENT") return children;
  return <Page><Empty title="Only admins can change this">Ask your team&apos;s owner or an admin.</Empty></Page>;
}
