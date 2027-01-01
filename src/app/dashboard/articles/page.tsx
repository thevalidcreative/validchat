import type { Metadata } from "next";
import { Articles } from "@/admin/Articles";

export const metadata: Metadata = { title: "Help articles" };

export default function Page() {
  return <Articles />;
}
