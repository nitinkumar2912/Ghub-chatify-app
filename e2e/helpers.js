const { randomUUID } = require("node:crypto");
const { expect } = require("@playwright/test");

const PASSWORD = "a-long-enough-password";

/** Reads the newest link that was emailed to this address. */
async function emailedLink(email) {
  let link;
  await expect
    .poll(async () => {
      const inbox = await (await fetch("http://127.0.0.1:3101")).json();
      const mail = inbox.filter(({ to }) => to === email).at(-1);
      link = mail?.text.match(/https?:\/\/\S+token=\S+/)?.[0];
      return Boolean(link);
    })
    .toBe(true);
  return link;
}

/** Creates an account through the real pages and the real email link. */
async function signUp(page, name) {
  const email = `${randomUUID()}@mingle.test`;
  // Every person gets an address of their own, so tests do not share a rate limit.
  await page.context().setExtraHTTPHeaders({ "x-test-ip": email });
  await page.goto("/signup");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await page.goto(await emailedLink(email));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  return { email };
}

const uniqueName = (name) => `${name} ${randomUUID().slice(0, 6)}`;

async function openChatWith(page, name) {
  await page.getByRole("searchbox").fill(name);
  await page.getByRole("navigation").getByRole("button", { name }).first().click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function send(page, text) {
  await page.getByRole("textbox", { name: /^Message / }).fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

module.exports = { PASSWORD, emailedLink, openChatWith, send, signUp, uniqueName };
