import type { Metadata } from "next";
import { AdminOnly } from "@/admin/AdminOnly";
import { SettingsPage } from "@/admin/SettingsPage";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return <AdminOnly><SettingsPage /></AdminOnly>;
}
