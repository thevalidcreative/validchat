import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test as base, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { prisma } from "@/lib/prisma";
import { shop } from "../tests/helpers";

/** A customer's website on its own origin, with styles that would break a careless widget. */
type Site = { url: string; key: string };

export async function serve(html: string) {
  const server = createServer((_, res) => res.setHeader("content-type", "text/html").end(html));
  await new Promise<void>((r) => void server.listen(0, r));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

export const test = base.extend<{ store: Awaited<ReturnType<typeof shop>>; site: Site; agent: Page }>({
  store: async ({}, use) => {
    await prisma.rateLimit.deleteMany();
    await use(await shop(["localhost"]));
  },
  site: async ({ store }, use) => {
    const key = store.company.apiKey;
    const html = `<!doctype html><html lang="en"><title>Corner shop</title><meta name="viewport" content="width=device-width">
      <style>*{font-family:cursive!important;color:hotpink!important}button{display:none!important}iframe{width:10px!important}</style>
      <h1 id="customer-page">Corner shop</h1><script async src="http://localhost:3100/widget.js" data-key="${key}"></script></html>`;
    const site = await serve(html);
    await use({ url: site.url, key });
    site.close();
  },
  agent: async ({ browser, store }, use) => {
    const page = await dashboard(browser, store.owner.cookie);
    await use(page);
    await page.context().close();
  },
});

export async function dashboard(browser: Browser, cookie: string, options: BrowserContextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 850 }, ...options });
  const [name, value] = cookie.split("=");
  await context.addCookies([{ name, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);
  return context.newPage();
}

export async function openChat(page: Page, site: Site) {
  await page.goto(site.url);
  await page.getByRole("button", { name: "Chat with us" }).click();
  const chat = page.frameLocator('iframe[title="Chat window"]');
  await expect(chat.getByLabel("Write a message")).toBeVisible();
  return chat;
}
export type Chat = Awaited<ReturnType<typeof openChat>>;

export async function write(chat: Chat, text: string) {
  await chat.getByLabel("Write a message").fill(text);
  await chat.getByRole("button", { name: "Send" }).click();
}

export async function openInbox(agent: Page, text: string) {
  await agent.goto("/dashboard/inbox");
  await agent.getByRole("link", { name: new RegExp(text) }).click();
  await expect(agent.getByRole("log").getByText(text)).toBeVisible();
}

export async function answer(agent: Page, text: string) {
  await agent.getByLabel("Write a reply").fill(text);
  await agent.keyboard.press("Enter");
}
export { expect };
