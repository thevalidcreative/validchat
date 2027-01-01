import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "ValidChat: live chat for small businesses", template: "%s | ValidChat" },
  description: "Put a chat window on your website and answer customers from one shared inbox. Open source, and hosted wherever you like.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Runs before the first paint, so the page never flashes the wrong theme.
const THEME = `(function(){try{var t=localStorage.getItem("vc-theme")}catch(e){}var m=matchMedia("(prefers-color-scheme: dark)");var s=function(){var v=t;try{v=localStorage.getItem("vc-theme")}catch(e){}document.documentElement.dataset.theme=v==="dark"||v==="light"?v:m.matches?"dark":"light"};s();m.addEventListener("change",s);addEventListener("vc-theme",s)})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
