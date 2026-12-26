const { default: AxeBuilder } = require("@axe-core/playwright");
const { expect, test } = require("@playwright/test");
const { openChatWith, send, signUp, uniqueName } = require("./helpers");

const WIDTHS = [320, 390, 700, 768, 1024, 1440];

async function expectGoodPage(page, name) {
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}
async function expectAccessible(page, name) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(
      ({ id, nodes }) => `${id}: ${nodes[0].html.slice(0, 120)} ${nodes[0].failureSummary}`,
    ),
    `${name} accessibility`,
  ).toEqual([]);
}

test("public pages fit every width, are accessible, and log no errors", async ({ page }) => {
  const problems = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const titles = new Set();
  for (const path of ["/", "/login", "/signup", "/forgot-password", "/reset-password"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    titles.add(await page.title());
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await expectGoodPage(page, `${path} at ${width}px`);
    }
    for (const theme of ["dark", "light"]) {
      await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
      await expectAccessible(page, `${path} in ${theme}`);
    }
  }
  expect(titles.size, "every page has its own title").toBe(5);
  expect(problems).toEqual([]);
});

test("the sign-in form has visible icons and space around it", async ({ page }) => {
  await page.goto("/login");
  const icon = page.locator(".field-control > svg").first();
  await expect(icon).toBeVisible();
  const isOnTop = await icon.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return (
      element.contains(document.elementFromPoint(x + width / 2, y + height / 2)) ||
      document.elementFromPoint(x + width / 2, y + height / 2).contains(element)
    );
  });
  expect(isOnTop).toBe(true);
  for (const width of [390, 700]) {
    await page.setViewportSize({ width, height: 800 });
    const box = await page.locator(".auth-card").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(16);
    expect(box.width).toBeLessThanOrEqual(400);
  }
});

test("chat and profile fit every width and are accessible", async ({ page, browser }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const friend = await (await browser.newContext()).newPage();
  const friendName = uniqueName("Maya");
  await signUp(friend, friendName);
  await signUp(page, uniqueName("Sam"));
  await openChatWith(page, friendName);
  await send(page, "A long unbroken word: " + "abcdefghij".repeat(15));
  await expect(page.getByRole("log").getByText(/Sent|Delivered/)).toBeAttached();
  for (const path of [new URL(page.url()).pathname, "/chat", "/profile"]) {
    await page.goto(path);
    await page
      .getByText(/Maya|About you/)
      .first()
      .waitFor({ state: "attached" });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await expectGoodPage(page, `${path} at ${width}px`);
    }
    for (const theme of ["dark", "light"]) {
      await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
      await expectAccessible(page, `${path} in ${theme}`);
    }
  }
});

test("a sleeping server shows a message and never signs anyone out", async ({ page }) => {
  await signUp(page, uniqueName("Patient"));
  let isAsleep = true;
  await page.route("**/api/auth/session", (route) =>
    isAsleep ? route.fulfill({ status: 503, json: { message: "starting" } }) : route.continue(),
  );
  await page.goto("/chat");
  await expect(page.getByRole("status", { name: "Loading your messages" })).toBeVisible();
  await expect(page.getByText("The server is waking up")).toBeVisible({ timeout: 6000 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 1500 });
  await page.goto("/chat");
  isAsleep = false;
  await expect(page.getByRole("searchbox")).toBeVisible({
    timeout: 15_000,
  });
});

test("crawlers and browsers get the right files", async ({ request }) => {
  const get = async (path) => {
    const response = await request.get(path);
    return {
      status: response.status(),
      type: response.headers()["content-type"],
      headers: response.headers(),
      text: await response.text(),
    };
  };
  const robots = await get("/robots.txt");
  expect(robots.type).toContain("text/plain");
  expect(robots.text).toContain("Sitemap:");
  expect(JSON.parse((await get("/manifest.webmanifest")).text).icons).toHaveLength(3);
  for (const file of ["/og.png", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"])
    expect((await get(file)).type, file).toBe("image/png");
  expect((await get("/assets/missing.js")).status).toBe(404);
  const home = await get("/");
  expect(home.text).toContain('property="og:image" content="https://');
  expect(home.headers["cache-control"]).toBe("no-cache");
  const script = home.text.match(/src="(\/assets\/[^"]+)"/)[1];
  expect((await get(script)).headers["cache-control"]).toContain("immutable");
});

test("the page works when the 3D scene cannot load", async ({ page }) => {
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.route(/bubbleScene/, (route) => route.abort());
  await page.goto("/");
  await page.getByRole("textbox", { name: "Write to Maya" }).fill("Hi Maya");
  await page
    .getByRole("region", { name: "Try the chat" })
    .getByRole("button", { name: "Send" })
    .click();
  await expect(page.getByRole("log").getByText("Hi Maya")).toBeVisible();
  await expect(page.locator(".scene canvas")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("the app opens without the server, and says that it is waking up", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    const saved = await page.evaluate(async () => {
      const [name] = await caches.keys();
      return (await (await caches.open(name)).keys()).map(({ url }) => new URL(url).pathname);
    });
    expect(saved).toContain("/");
    expect(saved.filter((path) => path.startsWith("/api"))).toEqual([]);

    await context.setOffline(true);
    // Neither page was opened before, so this also proves that their code was saved.
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await page.goto("/signup");
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await expect(page.getByText("The server is waking up")).toBeVisible({ timeout: 6000 });
    await context.setOffline(false);
    await expect(page.getByText("The server is waking up")).toBeHidden({ timeout: 15_000 });
  });
});

test("a web page from the host is not mistaken for being signed out", async ({ page }) => {
  await signUp(page, uniqueName("Patient"));
  let isAsleep = true;
  await page.route("**/api/auth/session", (route) =>
    isAsleep
      ? route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Starting</h1>" })
      : route.continue(),
  );
  await page.goto("/chat");
  await expect(page.getByText("The server is waking up")).toBeVisible({ timeout: 6000 });
  expect(new URL(page.url()).pathname).toBe("/chat");
  isAsleep = false;
  await expect(page.getByRole("searchbox")).toBeVisible({ timeout: 15_000 });
});

test("after a long wait the page gives up and offers to try again", async ({ page }) => {
  let isDown = true;
  await page.route("**/api/auth/session", (route) => (isDown ? route.abort() : route.continue()));
  await page.clock.install();
  await page.goto("/login");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(async () => {
    await page.clock.runFor(20_000);
    await expect(retry).toBeVisible({ timeout: 100 });
  }).toPass({ timeout: 20_000 });
  isDown = false;
  await retry.click();
  await expect(retry).toBeHidden();
});
