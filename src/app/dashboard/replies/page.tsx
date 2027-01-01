import type { Metadata } from "next";
import { Replies } from "@/admin/Replies";

export const metadata: Metadata = { title: "Saved replies" };

export default function Page() {
  return <Replies />;
}
