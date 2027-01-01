import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { answer, dashboard, expect, openChat, openInbox, serve, test, write } from "./helpers";

test("a new owner signs up, installs the widget and sees it detected", async ({ page, browser }) => {
  const email = `${randomUUID()}@owner.example`;
  await page.goto("/");
  await page.getByRole("link", { name: "Create an account" }).first().click();
  await page.getByLabel("Your name").fill("Ann");
  await page.getByLabel("Business name").fill("Ann's Bakery");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 10 characters")).toBeVisible();
  await page.getByLabel("Password").fill("a long password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Waiting for the first visit")).toBeVisible();

  await page.getByLabel("Add a domain").fill("not a domain");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/isn't a domain/)).toBeVisible();
  await page.getByLabel("Add a domain").fill("localhost");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove localhost" })).toBeVisible();

  const snippet = await page.getByText("<script async").innerText();
  const customer = await browser.newPage();
  const bakery = await serve(`<!doctype html><h1>Bakery</h1>${snippet}`);
  await customer.goto(bakery.url);
  await expect(customer.getByRole("button", { name: "Chat with us" })).toBeVisible();
  await expect(page.getByText("Installed.")).toBeVisible({ timeout: 10_000 });
  await customer.close();
  bakery.close();
});

test("widget changes show in the preview and reach the site after saving", async ({ page, site, agent }) => {
  await agent.goto("/dashboard/widget");
  const preview = agent.frameLocator('iframe[title="Chat preview"]');
  await agent.getByLabel("Chat title").fill("Ask the baker");
  await agent.getByLabel("Language").selectOption("fr");
  await agent.getByLabel("Text on the button").fill("Une question ?");
  await expect(preview.getByRole("heading", { name: "Ask the baker" })).toBeVisible();
  await expect(preview.getByLabel("Écrivez un message")).toBeVisible();
  await agent.getByRole("button", { name: "Save widget" }).click();
  await expect(agent.getByText("Widget saved")).toBeVisible();
  await page.goto(site.url);
  await page.getByRole("button", { name: "Une question ?" }).click();
  await expect(page.locator("iframe").contentFrame().getByRole("heading", { name: "Ask the baker" })).toBeVisible();
});

test("saved replies fill in names, and articles can be found in the chat", async ({ page, site, agent }) => {
  await agent.goto("/dashboard/replies");
  await agent.getByRole("button", { name: "New saved reply" }).click();
  await agent.getByLabel("Shortcut").fill("hours");
  await agent.getByLabel("Reply", { exact: true }).fill("Hi {name}, we open at nine.");
  await agent.getByRole("button", { name: "Save reply" }).click();
  await expect(agent.getByRole("heading", { name: "/hours" })).toBeVisible();
  await agent.goto("/dashboard/articles");
  await agent.getByRole("button", { name: "New article" }).click();
  await agent.getByLabel("Title").fill("Opening times");
  await agent.getByLabel("Article", { exact: true }).fill("# Weekdays\nFrom **nine** to five.");
  await expect(agent.getByLabel("Preview").getByRole("heading", { name: "Weekdays" })).toBeVisible();
  await agent.getByRole("button", { name: "Save article" }).click();
  await expect(agent.getByText("Published")).toBeVisible();

  const chat = await openChat(page, site);
  await chat.getByRole("button", { name: "Help" }).click();
  await chat.getByLabel("Search help articles").fill("weekdays");
  await chat.getByRole("button", { name: "Opening times" }).click();
  await expect(chat.getByText("From nine to five.")).toBeVisible();
  await chat.getByRole("button", { name: "Chat", exact: true }).click();
  await write(chat, "When do you open?");
  await openInbox(agent, "When do you open?");
  await agent.getByLabel("Write a reply").fill("/ho");
  await agent.keyboard.press("Enter");
  await expect(agent.getByLabel("Write a reply")).toHaveValue("Hi there, we open at nine.");
  await agent.keyboard.press("Enter");
  await expect(chat.getByText("Hi there, we open at nine.")).toBeVisible();
});

test("an invited teammate joins, and agents don't see admin pages", async ({ browser, agent }) => {
  await agent.goto("/dashboard/team");
  await agent.getByRole("button", { name: "Invite someone" }).click();
  await agent.getByLabel("Email").fill(`${randomUUID()}@team.example`);
  await agent.getByRole("button", { name: "Create invite" }).click();
  const link = await agent.getByLabel("Link").inputValue();
  const mate = await browser.newPage();
  await mate.goto(link);
  await mate.getByLabel("Your name").fill("Jo");
  await mate.getByLabel("Password").fill("another long one");
  await mate.getByRole("button", { name: "Join the team" }).click();
  await expect(mate.getByRole("heading", { name: "Pick a chat" })).toBeVisible();
  await expect(mate.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await mate.goto("/dashboard/settings");
  await expect(mate.getByText("Only admins can change this")).toBeVisible();
  await mate.close();
});

test("settings save: office hours, retention, webhook", async ({ agent }) => {
  await agent.goto("/dashboard/settings");
  await agent.getByRole("switch", { name: "Keep office hours" }).click();
  await agent.getByLabel("Monday opens").fill("08:30");
  await agent.getByRole("button", { name: "Save office hours" }).click();
  await expect(agent.getByText("Office hours saved")).toBeVisible();
  await agent.getByLabel("Delete old chats automatically").selectOption("90");
  await agent.getByRole("button", { name: "Turn on deletion" }).click();
  await expect(agent.getByRole("dialog")).toHaveCount(0);
  await agent.getByRole("button", { name: "Add a webhook" }).click();
  await agent.getByLabel("Address").fill("http://localhost:3100/api/health");
  await agent.getByRole("button", { name: "Save webhook" }).click();
  await agent.getByRole("button", { name: "Send a test" }).click();
  await expect(agent.getByText(/Failed: 4|Last answer: 4/).first()).toBeVisible();
  await agent.reload();
  await expect(agent.getByLabel("Monday opens")).toHaveValue("08:30");
  await expect(agent.getByLabel("Delete old chats automatically")).toHaveValue("90");
});

test("the dashboard asks people to log in, and old addresses still lead somewhere", async ({ page }) => {
  for (const path of ["/dashboard/inbox", "/auth", "/onboarding", "/dashboard/chats"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  expect((await page.goto("/nope"))!.status()).toBe(404);
});

async function audit(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).exclude("#customer-page").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`)).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test(`accessibility checks pass in the ${scheme} theme, with no script errors`, async ({ browser, site, store }) => {
    test.setTimeout(90_000);
    const context = await browser.newContext({ colorScheme: scheme });
    const page = await context.newPage();
    const agent = await dashboard(browser, store.owner.cookie, { colorScheme: scheme });
    const errors: string[] = [];
    for (const p of [page, agent]) p.on("pageerror", (e) => errors.push(e.message)).on("console", (m) => m.type() === "error" && errors.push(m.text()));
    for (const path of ["/", "/login", "/signup", "/forgot"]) {
      await page.goto(path);
      await audit(page, path);
    }
    const chat = await openChat(page, site);
    await write(chat, "hello");
    await openInbox(agent, "hello");
    await answer(agent, "hi there");
    await expect(chat.getByText("hi there")).toBeVisible();
    await audit(page, "widget");
    await audit(agent, "inbox");
    for (const path of ["replies", "articles", "reports", "widget", "team", "settings", "profile"]) {
      await agent.goto(`/dashboard/${path}`);
      await expect(agent.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(agent.getByText("Loading", { exact: true })).toHaveCount(0);
      await audit(agent, path);
    }
    expect(errors).toEqual([]);
    await context.close();
    await agent.context().close();
  });
}

test("nothing runs off the edge of a small phone", async ({ browser, page, site, store }) => {
  const chat = await openChat(page, site);
  await write(chat, "A long first message that has to be cut short in the list, with averylongwordthatcannotbreakanywhere".repeat(2));
  await expect(chat.getByText("Sent")).toBeVisible();
  const phone = await dashboard(browser, store.owner.cookie, { viewport: { width: 320, height: 640 } });
  const check = async (name: string) => {
    await expect(phone.getByText("Loading", { exact: true })).toHaveCount(0);
    await phone.waitForTimeout(200);
    const outside = await phone.evaluate(() => {
      const scrolls = (e: Element | null): boolean => !!e && (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth && e.tagName !== "MAIN" ? true : scrolls(e.parentElement));
      return [...document.querySelectorAll("main *, nav *, header *")]
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).position !== "absolute" && !scrolls(e.parentElement) && !e.closest("iframe, svg"))
        .map((e) => `${e.tagName} ${e.className} ${e.textContent?.slice(0, 30)}`);
    });
    expect.soft(outside, name).toEqual([]);
  };
  for (const path of ["/", "/login", "/dashboard/inbox", "/dashboard/replies", "/dashboard/articles", "/dashboard/reports", "/dashboard/widget", "/dashboard/team", "/dashboard/settings", "/dashboard/profile"]) {
    await phone.goto(path);
    await check(path);
  }
  await phone.goto("/dashboard/inbox");
  await phone.getByRole("link", { name: /A long first message/ }).click();
  await expect(phone.getByLabel("Write a reply")).toBeVisible();
  await check("conversation");
  await phone.context().close();
});
