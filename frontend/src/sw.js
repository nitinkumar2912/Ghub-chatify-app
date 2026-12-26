// Keeps the app itself in the browser, so it opens at once while the server is asleep.
// The build fills in the two values below. Messages and accounts are never stored here.
const PREFIX = "mingle-app-";
const CACHE = `${PREFIX}__VERSION__`;
const FILES = ["__FILES__"];
const PAGE = "/";

/** While the server sleeps, Render answers every address with its own page. Never save that. */
async function isOurs(url, response) {
  if (!response.ok) return false;
  const isHtml = (response.headers.get("content-type") || "").includes("text/html");
  if (url !== PAGE) return !isHtml;
  return isHtml && (await response.clone().text()).includes('id="root"');
}

async function save() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [PAGE, "/theme.js", "/favicon.svg", ...FILES].map(async (url) => {
      const response = await fetch(url, { cache: "no-cache" });
      if (!(await isOurs(url, response))) throw new Error(`Could not save ${url}`);
      await cache.put(url, response);
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(save().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX));
      // An open tab may still need files from the version before this one.
      const old = names.filter((name) => name !== CACHE).slice(0, -1);
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

async function openPage(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(PAGE)) || fetch(request);
}

async function openFile(request, path) {
  const saved = await caches.match(path);
  if (saved) return saved;
  const response = await fetch(request);
  if (path.startsWith("/assets/") && (await isOurs(path, response))) {
    const cache = await caches.open(CACHE);
    await cache.put(path, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  if (/^\/(api|socket\.io|health)(\/|$)/.test(pathname)) return;

  const isFile = /\.[a-z0-9]+$/i.test(pathname);
  if (request.mode === "navigate" && !isFile) event.respondWith(openPage(request));
  else if (pathname.startsWith("/assets/") || ["/theme.js", "/favicon.svg"].includes(pathname))
    event.respondWith(openFile(request, pathname));
});
