import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { io as connect } from "socket.io-client";

const MONGO = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27018";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost|mongo)(:\d+)?\/?$/.test(MONGO)) {
  throw new Error("Tests create and drop databases, so MONGO_TEST_URI must be a local server.");
}
export const PASSWORD = "mingle-test-password";

/** Starts the real app on a random port with its own temporary database. */
export async function startApp(env = {}) {
  Object.assign(process.env, {
    NODE_ENV: "test",
    MONGO_URI: `${MONGO.replace(/\/$/, "")}/mingle_test_${randomUUID().slice(0, 8)}`,
    JWT_SECRET: "test-secret-that-is-long-enough-to-use",
    CLIENT_URL: "https://mingle.test",
    CLIENT_IP_HEADER: "x-test-ip",
    EMAIL_VERIFICATION_REQUIRED: "true",
    EMAIL_FROM: "hello@mingle.test",
    BREVO_API_KEY: "test",
    ARCJET_KEY: "",
    ...env,
  });

  // Emails go to this list instead of the provider.
  const emails = [];
  const mail = { fail: false };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith("https://api.brevo.com/")) return realFetch(url, options);
    if (mail.fail) return Response.json({ message: "down" }, { status: 500 });
    const { to, subject, textContent } = JSON.parse(options.body);
    const token = textContent.match(/token=([\w%-]+)/)?.[1];
    emails.push({ to: to[0].email, subject, text: textContent, token });
    return Response.json({ messageId: randomUUID() });
  };

  const { createApp } = await import("../src/app.js");
  const { createSocketServer } = await import("../src/socket.js");
  const { prepareDatabase } = await import("../src/lib/prepareDatabase.js");
  const { default: User } = await import("../src/models/User.js");

  mongoose.set("autoIndex", false);
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await prepareDatabase();
  const app = createApp();
  const server = createServer(app);
  const io = createSocketServer(server);
  app.set("io", io);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];

  /** A tiny browser: it keeps cookies, and has its own IP address so limits do not mix. */
  function client() {
    const cookies = new Map();
    const ip = `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250)).join(".")}`;
    const cookieHeader = () => [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    async function request(method, path, body, headers = {}) {
      const response = await realFetch(`${origin}/api${path}`, {
        method,
        headers: {
          "x-test-ip": ip,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(cookies.size ? { cookie: cookieHeader() } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      for (const cookie of response.headers.getSetCookie()) {
        const [name, value] = cookie.split(";", 1)[0].split("=");
        if (value) cookies.set(name, value);
        else cookies.delete(name);
      }
      const text = await response.text();
      return { status: response.status, headers: response.headers, body: text && JSON.parse(text) };
    }
    return {
      cookies,
      get: (path) => request("GET", path),
      post: (path, body, headers) => request("POST", path, body, headers),
      put: (path, body) => request("PUT", path, body),
      patch: (path, body) => request("PATCH", path, body),
      delete: (path) => request("DELETE", path),
      async socket() {
        const socket = connect(origin, {
          extraHeaders: { cookie: cookieHeader() },
          transports: ["websocket"],
          reconnection: false,
        });
        sockets.push(socket);
        socket.log = [];
        socket.onAny((event, payload) => socket.log.push({ event, payload }));
        await new Promise((resolve, reject) => {
          socket.once("connect", resolve);
          socket.once("connect_error", reject);
        });
        return socket;
      },
    };
  }

  /** Creates a verified account and signs it in. */
  async function person(fullName, extra = {}) {
    const email = `${randomUUID()}@mingle.test`;
    const user = await User.create({
      fullName,
      email,
      password: await bcrypt.hash(PASSWORD, 4),
      emailVerified: true,
      ...extra,
    });
    const browser = client();
    const { status } = await browser.post("/auth/login", { email, password: PASSWORD });
    if (status !== 200) throw new Error(`Test login failed with ${status}`);
    return Object.assign(browser, { id: user._id.toString(), email });
  }

  async function stop() {
    for (const socket of sockets) socket.disconnect();
    await io.close();
    await sleep(100);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    globalThis.fetch = realFetch;
  }

  return { origin, io, emails, mail, client, person, stop };
}

/** Waits until check() returns something truthy, and returns that value. */
export async function until(check, what = "condition", timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await sleep(15);
  }
}

export const received = (socket, event, matches = () => true) =>
  until(
    () => socket.log.find((entry) => entry.event === event && matches(entry.payload))?.payload,
    event,
  );
