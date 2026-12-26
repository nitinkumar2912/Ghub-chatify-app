import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PASSWORD, startApp, until } from "../helpers.js";

let app, User, Session;
before(async () => {
  app = await startApp();
  ({ default: User } = await import("../../src/models/User.js"));
  ({ default: Session } = await import("../../src/models/Session.js"));
});
after(() => app.stop());

const signup = (browser, email, password = PASSWORD) =>
  browser.post("/auth/signup", { fullName: "Asha", email, password });
const emailsTo = (address) => app.emails.filter(({ to }) => to === address);

test("signup, verify, and use the account", async () => {
  const browser = app.client();
  const email = "asha@mingle.test";
  const created = await signup(browser, email);
  assert.equal(created.status, 202);
  assert.equal(browser.cookies.size, 0, "no session before the address is verified");

  const early = await browser.post("/auth/login", { email, password: PASSWORD });
  assert.equal(early.status, 403);
  assert.equal(early.body.code, "EMAIL_NOT_VERIFIED");

  const [{ token, text }] = emailsTo(email);
  assert.match(text, /https:\/\/mingle\.test\/verify-email\?token=/);
  const stored = await User.findOne({ email }).select("+emailVerificationTokenHash");
  assert.notEqual(stored.emailVerificationTokenHash, token, "only a hash is stored");

  const wrong = await browser.post("/auth/verify-email", { token, password: "someone-elses-pass" });
  assert.equal(wrong.status, 401, "the link alone is not enough");
  const verified = await browser.post("/auth/verify-email", { token, password: PASSWORD });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.password, undefined);
  assert.equal((await browser.post("/auth/session")).body.user.email, email);

  const again = await browser.post("/auth/verify-email", { token, password: PASSWORD });
  assert.equal(again.body.code, "LINK_INVALID", "a link works once");
});

test("signup does not reveal that an address is registered", async () => {
  const person = await app.person("Existing");
  const fresh = await signup(app.client(), "fresh@mingle.test");
  const taken = await signup(app.client(), person.email, "attacker-password");
  assert.equal(taken.status, fresh.status);
  assert.deepEqual(Object.keys(taken.body), Object.keys(fresh.body));
  assert.match(emailsTo(person.email)[0].subject, /already have/);
  const login = await app.client().post("/auth/login", { email: person.email, password: PASSWORD });
  assert.equal(login.status, 200, "the real password still works");
});

test("a failed email is reported and can be retried immediately", async () => {
  const email = "retry@mingle.test";
  app.mail.fail = true;
  const failed = await signup(app.client(), email);
  app.mail.fail = false;
  assert.equal(failed.status, 503);
  assert.equal(failed.body.code, "EMAIL_SEND_FAILED");
  assert.equal((await signup(app.client(), email)).status, 202);
  assert.equal(emailsTo(email).length, 1);
});

test("resending has a cooldown and replaces the old link", async () => {
  const email = "resend@mingle.test";
  await signup(app.client(), email);
  await app.client().post("/auth/resend-verification", { email });
  assert.equal(emailsTo(email).length, 1, "still in the cooldown");

  await User.updateOne({ email }, { verificationSentAt: new Date(Date.now() - 61_000) });
  await app.client().post("/auth/resend-verification", { email });
  await until(() => emailsTo(email).length === 2, "second email");
  const [first, second] = emailsTo(email);
  const verify = (token) => app.client().post("/auth/verify-email", { token, password: PASSWORD });
  assert.equal((await verify(first.token)).status, 400);
  assert.equal((await verify(second.token)).status, 200);
});

test("password reset works once and signs out every device", async () => {
  const person = await app.person("Forgetful");
  const socket = await person.socket();
  const known = await app.client().post("/auth/forgot-password", { email: person.email });
  const unknown = await app.client().post("/auth/forgot-password", { email: "no@mingle.test" });
  assert.deepEqual(known.body, unknown.body);

  const { token } = await until(() => emailsTo(person.email)[0], "reset email");
  const reset = () =>
    app.client().post("/auth/reset-password", { token, password: "brand-new-password" });
  assert.deepEqual(
    (await Promise.all([reset(), reset()])).map(({ status }) => status).sort(),
    [200, 400],
    "two uses at the same moment cannot both succeed",
  );
  assert.equal((await person.post("/auth/session")).body.user, null);
  await until(() => socket.disconnected, "socket disconnect");
  const login = (password) => app.client().post("/auth/login", { email: person.email, password });
  assert.equal((await login(PASSWORD)).status, 401);
  assert.equal((await login("brand-new-password")).status, 200);
});

test("an expired reset link is rejected", async () => {
  const person = await app.person("Late");
  await app.client().post("/auth/forgot-password", { email: person.email });
  const { token } = await until(() => emailsTo(person.email)[0], "reset email");
  await User.updateOne({ email: person.email }, { passwordResetExpiresAt: new Date(0) });
  const late = await app
    .client()
    .post("/auth/reset-password", { token, password: "brand-new-password" });
  assert.equal(late.status, 400);
});

test("session returns 200 with null for visitors and refreshes expired access tokens", async () => {
  const visitor = await app.client().post("/auth/session");
  assert.equal(visitor.status, 200);
  assert.deepEqual(visitor.body, { user: null });

  const person = await app.person("Returning");
  person.cookies.delete("jwt");
  const session = await person.post("/auth/session");
  assert.equal(session.body.user._id, person.id);
  assert.ok(person.cookies.get("jwt"));
});

test("two tabs can refresh together, but an old token used later ends the session", async () => {
  const person = await app.person("Tabs");
  const oldToken = person.cookies.get("refreshToken");
  const refreshWith = async (token) => {
    const tab = app.client();
    tab.cookies.set("refreshToken", token);
    const { status } = await tab.post("/auth/refresh");
    return { status, tab };
  };
  const results = await Promise.all([refreshWith(oldToken), refreshWith(oldToken)]);
  assert.deepEqual(
    results.map(({ status }) => status),
    [204, 204],
  );
  const winner = results.find(({ tab }) => tab.cookies.get("refreshToken") !== oldToken).tab;

  await Session.updateOne({ userId: person.id }, { rotatedAt: new Date(Date.now() - 60_000) });
  assert.equal((await refreshWith(oldToken)).status, 401, "replayed after the grace period");
  assert.equal((await winner.post("/auth/session")).body.user, null, "the session is revoked");
});

test("logout closes sockets opened before the token was refreshed", async () => {
  const person = await app.person("Leaver");
  const socket = await person.socket();
  await person.post("/auth/refresh");
  await person.post("/auth/logout");
  await until(() => socket.disconnected, "socket disconnect");
  assert.equal(person.cookies.size, 0);
});

test("changing the password keeps this device and signs out the others", async () => {
  const person = await app.person("Careful");
  const other = app.client();
  await other.post("/auth/login", { email: person.email, password: PASSWORD });
  const change = (currentPassword) =>
    person.post("/auth/change-password", { currentPassword, newPassword: "another-password" });
  assert.equal((await change("wrong-password")).status, 400);
  assert.equal((await change(PASSWORD)).status, 200);
  assert.equal((await person.post("/auth/session")).body.user._id, person.id);
  assert.equal((await other.post("/auth/session")).body.user, null);
});

test("page loads do not use up the login limit, wrong passwords do", async () => {
  const person = await app.person("Busy");
  const browser = app.client();
  for (let i = 0; i < 12; i++) await browser.post("/auth/session");
  const login = (password, from = browser) =>
    from.post("/auth/login", { email: person.email, password });
  assert.equal((await login(PASSWORD)).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await login("wrong-password")).status, 401);
  assert.equal((await login(PASSWORD)).status, 429);
  assert.equal((await login(PASSWORD, app.client())).status, 200, "other people are not locked");
});

test("profile updates are validated and a username can be removed", async () => {
  const person = await app.person("Editor");
  const update = (body) => person.patch("/auth/update-user-profile", body);
  assert.equal((await update({ notificationPrefs: null })).status, 400);
  assert.equal((await update({ username: "no spaces" })).status, 400);
  assert.equal((await update({ username: "Editor_1" })).body.username, "editor_1");
  const other = await app.person("Copycat");
  assert.equal(
    (await other.patch("/auth/update-user-profile", { username: "editor_1" })).status,
    409,
  );
  assert.equal((await update({ username: "" })).body.username, undefined);
  const prefs = (await update({ notificationPrefs: { sound: false } })).body.notificationPrefs;
  assert.deepEqual([prefs.sound, prefs.messagePreview], [false, true]);
});

test("unsafe requests are refused", async () => {
  const browser = app.client();
  const login = { email: "a@mingle.test", password: "x" };
  const crossSite = await browser.post("/auth/login", login, { origin: "https://evil.example" });
  assert.equal(crossSite.status, 403);
  const injection = await browser.post("/auth/login", { email: { $ne: null }, password: "x" });
  assert.equal(injection.status, 400);
  const huge = await browser.post("/auth/login", { ...login, password: "x".repeat(200_000) });
  assert.equal(huge.status, 413);
  assert.equal((await browser.get("/messages/chats")).status, 401);
  const fake = await (
    await app.person("Uploader")
  ).put("/auth/update-profile", { profilePic: "data:image/png;base64,PHN2Zz4=" });
  assert.equal(fake.status, 400, "the bytes must really be an image");
});
