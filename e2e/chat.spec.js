const { expect, test } = require("@playwright/test");
const { PASSWORD, emailedLink, openChatWith, send, signUp, uniqueName } = require("./helpers");

async function twoPeople(browser) {
  const names = [uniqueName("Ana"), uniqueName("Ben")];
  const pages = await Promise.all(names.map(async () => (await browser.newContext()).newPage()));
  await Promise.all(pages.map((page, index) => signUp(page, names[index])));
  return { ana: pages[0], ben: pages[1], anaName: names[0], benName: names[1] };
}
const log = (page) => page.getByRole("log");

test("two people who never talked before can chat live", async ({ browser }) => {
  const { ana, ben, anaName, benName } = await twoPeople(browser);
  await openChatWith(ana, benName);
  await send(ana, "Hello from Ana");
  await expect(log(ana).getByText("Delivered")).toBeAttached();

  // Ben has never searched for Ana, and her chat appears anyway.
  const row = ben.getByRole("button", { name: new RegExp(anaName) });
  await expect(row).toContainText("1 unread");
  await expect(ben).toHaveTitle(/^\(1\)/);
  await row.click();
  await expect(log(ana).getByText("Read", { exact: true })).toBeAttached();
  await expect(ben).toHaveTitle(/^Messages/);

  await ben.getByRole("textbox", { name: /^Message / }).pressSequentially("typing now");
  await expect(ana.locator(".conversation-top")).toContainText("typing…");

  const message = ben.getByRole("article").filter({ hasText: "Hello from Ana" });
  await message.hover();
  await message.getByRole("button", { name: "React and more" }).click();
  await ben.getByRole("menuitem", { name: "React with 🎉" }).click();
  await expect(log(ana).getByRole("button", { name: "🎉 1" })).toBeVisible();

  await message.hover();
  await message.getByRole("button", { name: "Reply" }).click();
  await send(ben, "Hi Ana");
  await expect(log(ana).getByRole("article").filter({ hasText: "Hi Ana" })).toContainText(
    "Hello from Ana",
  );

  const own = ana.getByRole("article").filter({ hasText: "Hello from Ana" }).first();
  const menuFor = async (item) => {
    await own.hover();
    await own.getByRole("button", { name: "React and more" }).click();
    await ana.getByRole("menuitem", { name: item }).click();
  };
  await menuFor("Pin");
  await expect(ben.locator(".pinned-bar")).toContainText("Hello from Ana");
  await menuFor("Edit");
  await ana.getByRole("textbox", { name: /^Message / }).fill("Hello again");
  await ana.getByRole("button", { name: "Save" }).click();
  await expect(log(ben).getByText("Hello again").first()).toBeVisible();
});

test("messages written offline are sent once, in order, after reconnecting", async ({
  browser,
}) => {
  const { ana, ben, anaName, benName } = await twoPeople(browser);
  await openChatWith(ana, benName);
  await send(ana, "before");
  await ben.getByRole("button", { name: new RegExp(anaName) }).click();
  await expect(log(ben).getByText("before")).toBeVisible();

  await ana.context().setOffline(true);
  await send(ana, "first offline");
  await send(ana, "second offline");
  await expect(log(ana).getByText("Waiting to send").first()).toBeAttached();
  await ana.context().setOffline(false);

  await expect(log(ben).getByText("second offline")).toBeVisible({ timeout: 15_000 });
  await expect(log(ben).getByRole("article")).toHaveText([
    /before/,
    /first offline/,
    /second offline/,
  ]);
});

test("messages missed while disconnected appear after reconnecting", async ({ browser }) => {
  const { ana, ben, anaName, benName } = await twoPeople(browser);
  await openChatWith(ana, benName);
  await send(ana, "one");
  await ben.getByRole("button", { name: new RegExp(anaName) }).click();
  await expect(log(ben).getByText("one")).toBeVisible();

  // setOffline does not cut a WebSocket that is already open, so close it from the page.
  let isBlocked = true;
  await ben.route("**/socket.io/**", (route) => (isBlocked ? route.abort() : route.continue()));
  await ben.routeWebSocket("**/socket.io/**", (socket) =>
    isBlocked ? socket.close() : socket.connectToServer(),
  );
  await ben.reload();
  await expect(log(ben).getByText("one")).toBeVisible();
  await send(ana, "two, while away");
  await ben.waitForTimeout(500);
  isBlocked = false;
  await expect(log(ben).getByText("two, while away")).toBeVisible({ timeout: 25_000 });
});

test("search opens the chat at the message, even far back", async ({ browser }) => {
  const { ana, benName } = await twoPeople(browser);
  await openChatWith(ana, benName);
  await send(ana, "the needle sentence");
  const receiverId = ana.url().split("/").at(-1);
  for (let index = 0; index < 60; index++) {
    const response = await ana.request.post(`/api/messages/send/${receiverId}`, {
      data: { text: `filler ${index}` },
    });
    expect(response.status()).toBe(201);
  }
  await ana.goto("/chat");
  await ana.getByRole("searchbox").fill("eedle");
  await ana.getByRole("button", { name: /the needle sentence/ }).click();
  await expect(ana.locator("[data-highlighted]")).toContainText("needle");
  await expect(ana.locator("[data-highlighted]")).toBeInViewport();
});

test("forgot password, sign in with the new one, and sign out", async ({ page }) => {
  const { email } = await signUp(page, uniqueName("Forgetful"));
  await page.getByRole("link", { name: /Profile and settings/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByRole("heading", { name: "Forgot your password?" }).waitFor();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await page.goto(await emailedLink(email));
  await page.getByLabel("New password", { exact: true }).fill("a-completely-new-password");
  await page.getByRole("button", { name: "Save password" }).click();
  await page.getByRole("heading", { name: "Welcome back" }).waitFor();

  const signIn = async (password) => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
  };
  await signIn(PASSWORD);
  await expect(page.getByRole("alert")).toHaveText("Invalid email or password");
  await signIn("a-completely-new-password");
  await expect(page).toHaveURL(/\/chat$/);
});
