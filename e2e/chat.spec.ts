import { prisma } from "@/lib/prisma";
import { answer, dashboard, expect, openChat, openInbox, test, write } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("a whole conversation: typing, receipts, moving pages, closing, rating", async ({ page, site, agent }) => {
  const chat = await openChat(page, site);
  await write(chat, "Do you deliver to Leeds?");
  await expect(chat.getByText("Sent")).toBeVisible();
  await openInbox(agent, "Do you deliver to Leeds?");
  await expect(chat.getByText("Seen")).toBeVisible();

  await agent.getByLabel("Write a reply").pressSequentially("Yes, we");
  await expect(chat.getByText("OWNER person is typing")).toBeVisible();
  await answer(agent, "Yes, we do!");
  await expect(chat.getByText("Yes, we do!")).toBeVisible();
  await expect(agent.getByRole("log").getByText(/\bRead$/)).toBeVisible();

  await chat.getByLabel("Write a message").pressSequentially("Great");
  await expect(agent.getByText(/is typing/)).toBeVisible();

  // The chat follows the visitor to the next page, and the button shows replies they missed.
  await page.goto(`${site.url}other`);
  await expect(page.getByRole("button", { name: "Chat with us" })).toBeVisible();
  await answer(agent, "Anything else?");
  await page.getByRole("button", { name: "Chat with us (1)" }).click();
  await expect(chat.getByText("Do you deliver to Leeds?")).toBeVisible();
  await expect(chat.getByText("Anything else?")).toBeVisible();

  await agent.getByRole("button", { name: "Close chat" }).click();
  await chat.getByRole("button", { name: "4 out of 5" }).click();
  await expect(agent.getByText("4 out of 5").first()).toBeVisible();
});

test("messages written offline arrive once and in order", async ({ page, site, agent }) => {
  const chat = await openChat(page, site);
  await write(chat, "before");
  await openInbox(agent, "before");
  await page.context().setOffline(true);
  await write(chat, "first while offline");
  await write(chat, "second while offline");
  await expect(chat.getByText("Sending")).toHaveCount(2);
  await page.waitForTimeout(1500);
  await expect(agent.getByRole("log").getByText("first while offline")).toHaveCount(0);
  await page.context().setOffline(false);
  await expect(agent.getByRole("log").getByText("second while offline")).toBeVisible({ timeout: 20_000 });
  const text = await agent.getByRole("log").innerText();
  expect(text.match(/before|first while offline|second while offline/g)).toEqual(["before", "first while offline", "second while offline"]);
});

test("an agent who was offline catches up, and their reply still goes out", async ({ page, site, agent }) => {
  const chat = await openChat(page, site);
  await write(chat, "one");
  await openInbox(agent, "one");
  await agent.context().setOffline(true);
  await write(chat, "two");
  await expect(chat.getByText("two")).toBeVisible();
  await answer(agent, "my reply");
  await agent.context().setOffline(false);
  await expect(agent.getByRole("log").getByText("two")).toBeVisible({ timeout: 20_000 });
  await expect(chat.getByText("my reply")).toHaveCount(1, { timeout: 20_000 });
});

test("works where live connections are blocked, by checking every few seconds", async ({ page, site, agent }) => {
  for (const p of [page, agent]) {
    await p.context().route("**/socket.io/**", (r) => r.abort());
    await p.context().routeWebSocket("**/socket.io/**", (ws) => ws.close());
  }
  const chat = await openChat(page, site);
  await write(chat, "slow network");
  await openInbox(agent, "slow network");
  await answer(agent, "still here");
  await expect(chat.getByText("still here")).toBeVisible({ timeout: 15_000 });
  await write(chat, "good to know");
  await expect(agent.getByRole("log").getByText("good to know")).toBeVisible({ timeout: 15_000 });
});

test("sends pictures, refuses fakes, and shows scripts as plain text", async ({ page, site, agent }) => {
  const chat = await openChat(page, site);
  await chat.locator('input[type="file"]').setInputFiles({ name: "pot.png", mimeType: "image/png", buffer: PNG });
  await chat.getByRole("button", { name: "Send" }).click();
  const attack = '<img src=x onerror="document.title=1"><script>alert(1)</script>';
  await write(chat, attack);
  await agent.goto("/dashboard/inbox");
  await agent.getByRole("link", { name: /onerror/ }).click();
  await expect(agent.getByRole("log").getByText(attack)).toBeVisible();
  const image = agent.getByRole("log").getByAltText("pot.png");
  await expect(image).toBeVisible();
  expect(await image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await chat.locator('input[type="file"]').setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<script>") });
  await expect(chat.getByText("The file's contents don't match its type.")).toBeVisible();
});

test("outside office hours it asks for an email before sending", async ({ page, site, store, agent }) => {
  const day = { on: false, from: "09:00", to: "17:00" };
  await prisma.company.update({ where: { id: store.company.id }, data: { officeHours: { enabled: true, timezone: "UTC", days: Array(7).fill(day) } } });
  await page.goto(site.url);
  await page.getByRole("button", { name: "Chat with us" }).click();
  const chat = page.frameLocator('iframe[title="Chat window"]');
  await expect(chat.getByText("We're closed right now")).toBeVisible();
  await chat.getByLabel("Your email").fill("pat@example.com");
  await write(chat, "Call me tomorrow");
  await openInbox(agent, "Call me tomorrow");
  await expect(agent.getByText("pat@example.com").first()).toBeVisible();
});

test("does not appear on a site that isn't listed", async ({ page, site, store }) => {
  await prisma.company.update({ where: { id: store.company.id }, data: { allowedDomains: ["elsewhere.example"] } });
  const warning = page.waitForEvent("console", (m) => m.text().includes("not on this key's list"));
  await page.goto(site.url);
  await warning;
  await expect(page.locator("#validchat")).toHaveCount(0);
});

test("keyboard: opens, closes with Escape, and returns focus", async ({ page, site }) => {
  await page.goto(site.url);
  const button = page.getByRole("button", { name: "Chat with us" });
  await button.focus();
  await page.keyboard.press("Enter");
  const input = page.frameLocator('iframe[title="Chat window"]').getByLabel("Write a message");
  await input.press("Escape");
  await expect(page.locator('iframe[title="Chat window"]')).toBeHidden();
  await expect(button).toBeFocused();
});

test("fills the screen on a phone", async ({ browser, site }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const chat = await openChat(page, site);
  expect(await page.locator('iframe[title="Chat window"]').boundingBox()).toEqual({ x: 0, y: 0, width: 375, height: 667 });
  await chat.getByRole("button", { name: "Close chat" }).click();
  await expect(page.getByRole("button", { name: "Chat with us" })).toBeVisible();
  await context.close();
});

test("a visitor deletes their chat and it leaves the inbox", async ({ page, site, agent }) => {
  const chat = await openChat(page, site);
  await write(chat, "forget me");
  await openInbox(agent, "forget me");
  await chat.getByRole("button", { name: "Options" }).click();
  await chat.getByRole("button", { name: "Delete my chat and details" }).click();
  await chat.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(chat.getByText("Your chat and details were deleted.")).toBeVisible();
  await expect(agent.getByText("This chat was deleted")).toBeVisible();
  await expect(agent.getByRole("link", { name: /forget me/ })).toHaveCount(0);
});

test("two agents share one inbox", async ({ browser, page, site, store, agent }) => {
  const { member } = await import("../tests/helpers");
  const second = await member(store.company.id, "AGENT");
  const other = await dashboard(browser, second.cookie);
  const chat = await openChat(page, site);
  await write(chat, "who takes this?");
  await openInbox(agent, "who takes this?");
  await openInbox(other, "who takes this?");
  await agent.getByRole("button", { name: "Private note" }).click();
  await agent.getByLabel("Write a private note").fill("yours, I'm at lunch");
  await agent.keyboard.press("Enter");
  await expect(other.getByText("yours, I'm at lunch")).toBeVisible();
  await agent.getByLabel("Assigned to").selectOption(second.uid);
  await expect(other.getByLabel("Assigned to")).toHaveValue(second.uid);
  await expect(chat.getByText("lunch")).toHaveCount(0);
  await other.context().close();
});
