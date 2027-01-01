import type { Metadata } from "next";
import { AdminOnly } from "@/admin/AdminOnly";
import { WidgetEditor } from "@/admin/WidgetEditor";

export const metadata: Metadata = { title: "Widget" };

export default function Page() {
  return <AdminOnly><WidgetEditor /></AdminOnly>;
}
