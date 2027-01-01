import type { WidgetConfig } from "../lib/settings";

/** Messages between widget.js on the customer's page and the chat iframe. */
export type Page = { url: string; title: string };
export type ToFrame =
  | { vc: 1; type: "init"; token: string; page: Page; open: boolean }
  | { vc: 1; type: "token"; token: string | null }
  | { vc: 1; type: "visible"; open: boolean; page: Page }
  | { vc: 1; type: "preview"; config: WidgetConfig; name: string; closed: boolean };
export type FromFrame =
  | { vc: 1; type: "ready" }
  | { vc: 1; type: "token" }
  | { vc: 1; type: "close" }
  | { vc: 1; type: "erased" }
  | { vc: 1; type: "unread"; count: number };
