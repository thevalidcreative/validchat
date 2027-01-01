import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { agentFromCookie } from "@/lib/http";
import { aiConfigured, emailConfigured } from "@/lib/env";
import { Shell } from "@/ui/Shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const auth = await agentFromCookie((await headers()).get("cookie"));
  if (!auth) redirect("/login");
  const { agent, company } = auth;
  return (
    <Shell
      me={{
        id: agent.uid,
        name: agent.name,
        email: agent.email,
        role: agent.role,
        away: agent.away,
        emailNotify: agent.emailNotify,
        company: { name: company.name, key: company.apiKey, installed: Boolean(company.widgetSeenAt) },
        features: { email: emailConfigured(), ai: aiConfigured() && company.aiEnabled },
      }}
    >
      {children}
    </Shell>
  );
}
