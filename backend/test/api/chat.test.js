import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { PASSWORD, received, startApp, until } from "../helpers.js";

let app, Conversation, Message, ana, ben, eve;
before(async () => {
  app = await startApp();
  ({ default: Conversation } = await import("../../src/models/Conversation.js"));
  ({ default: Message } = await import("../../src/models/Message.js"));
});
beforeEach(async () => {
  [ana, ben, eve] = await Promise.all(["Ana Rao", "Ben Lee", "Eve X"].map((n) => app.person(n)));
});
after(() => app.stop());

const send = async (from, to, body) => {
  const response = await from.post(
    `/messages/send/${to.id}`,
    typeof body === "string" ? { text: body } : body,
  );
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body;
};
const chatWith = async (me, other) =>
  (await me.get("/messages/chats")).body.chats.find(({ _id }) => _id === other.id);

test("a message reaches both people live, with the sender's profile", async () => {
  const [anaSocket, benSocket] = await Promise.all([ana.socket(), ben.socket()]);
  const message = await send(ana, ben, "hello");
  assert.ok(message.deliveredAt);
  const live = await received(benSocket, "message:new");
  assert.equal(live.text, "hello");
  assert.equal(live.partner.fullName, "Ana Rao", "a stranger can be shown in the chat list");
  assert.equal(live.partner.email, undefined);
  assert.equal((await received(anaSocket, "message:new")).partner._id, ben.id);
});

test("retrying the same message stores it once, even at the same moment", async () => {
  const body = { text: "once", clientMessageId: randomUUID() };
  const post = () => ana.post(`/messages/send/${ben.id}`, body);
  const results = await Promise.all([post(), post(), post()]);
  assert.equal(new Set(results.map((result) => result.body._id)).size, 1);
  assert.equal((await ben.get(`/messages/${ana.id}`)).body.messages.length, 1);
});

test("history is ordered and paginated without gaps", async () => {
  const createdAt = new Date();
  await Message.insertMany(
    Array.from({ length: 7 }, (_, i) => ({
      senderId: ana.id,
      receiverId: ben.id,
      text: `m${i}`,
      createdAt,
    })),
  );
  const first = (await ben.get(`/messages/${ana.id}?limit=4`)).body;
  const second = (await ben.get(`/messages/${ana.id}?limit=4&cursor=${first.nextCursor}`)).body;
  const texts = [...second.messages, ...first.messages].map(({ text }) => text);
  assert.deepEqual(texts, ["m0", "m1", "m2", "m3", "m4", "m5", "m6"]);
  assert.deepEqual([first.hasMore, second.hasMore], [true, false]);
});

test("unread counts ignore deleted messages and clear on every tab when read", async () => {
  await send(ana, ben, "one");
  const removed = await send(ana, ben, "two");
  await ana.delete(`/messages/${removed._id}`);
  assert.equal((await chatWith(ben, ana)).unreadCount, 1);
  await ben.get(`/messages/${ana.id}`);
  assert.equal((await chatWith(ben, ana)).unreadCount, 1, "loading history is not reading it");

  const [anaSocket, tab, otherTab] = await Promise.all([ana.socket(), ben.socket(), ben.socket()]);
  await received(anaSocket, "message:delivered");
  const { deliveredAt } = await Message.findOne({ text: "one", senderId: ana.id });
  await sleep(20);
  tab.emit("message:read", { withUserId: ana.id });
  await received(anaSocket, "message:read");
  await received(otherTab, "conversation:read", ({ withUserId }) => withUserId === ana.id);
  assert.equal((await chatWith(ben, ana)).unreadCount, 0);
  const after = await Message.findOne({ text: "one", senderId: ana.id });
  assert.deepEqual(after.deliveredAt, deliveredAt, "the delivery time is not overwritten");
});

test("only the sender can edit or delete, and only participants can react or pin", async () => {
  const { _id } = await send(ana, ben, "mine");
  for (const other of [ben, eve]) {
    assert.equal((await other.patch(`/messages/${_id}`, { text: "hacked" })).status, 404);
    assert.equal((await other.delete(`/messages/${_id}`)).status, 404);
  }
  assert.equal((await eve.post(`/messages/${_id}/reactions`, { emoji: "👍" })).status, 404);
  assert.equal((await eve.post(`/messages/${_id}/pin`)).status, 404);

  assert.equal((await ana.patch(`/messages/${_id}`, { text: "edited" })).body.text, "edited");
  const react = (who) => who.post(`/messages/${_id}/reactions`, { emoji: "👍" });
  await Promise.all([react(ana), react(ben)]);
  const reactions = async () => (await ana.get(`/messages/${ben.id}`)).body.messages[0].reactions;
  assert.equal((await reactions()).length, 2, "simultaneous reactions are both kept");
  await react(ben);
  assert.equal((await reactions()).length, 1);

  await ben.post(`/messages/${_id}/pin`);
  assert.equal((await ana.get(`/messages/${ben.id}/pinned`)).body[0]._id, _id);
  const deleted = (await ana.delete(`/messages/${_id}`)).body;
  assert.deepEqual([deleted.text, deleted.reactions, deleted.isPinned], ["", [], false]);
  assert.equal((await ana.patch(`/messages/${_id}`, { text: "back" })).status, 404);
});

test("replies carry a preview and cannot point at someone else's conversation", async () => {
  const original = await send(ana, ben, "original");
  const reply = await send(ben, ana, { text: "reply", replyTo: original._id });
  assert.equal(reply.replyTo.text, "original");
  const leak = await eve.post(`/messages/send/${ana.id}`, { text: "x", replyTo: original._id });
  assert.equal(leak.status, 400);
});

test("blocking is enforced on the server in both directions", async () => {
  const { _id } = await send(ana, ben, "before the block");
  const [anaSocket, benSocket] = await Promise.all([ana.socket(), ben.socket()]);
  await received(benSocket, "presence:snapshot");
  await ana.post(`/messages/people/${ben.id}/block`, { blocked: true });
  const offline = await received(benSocket, "presence:update", ({ online }) => !online);
  assert.equal(offline.userId, ana.id, "a blocked person no longer sees them online");

  for (const [me, other] of [
    [ana, ben],
    [ben, ana],
  ]) {
    assert.equal((await me.post(`/messages/send/${other.id}`, { text: "hi" })).status, 404);
    assert.equal((await me.get(`/messages/${other.id}`)).status, 404);
    assert.equal((await me.get(`/messages/${other.id.toUpperCase()}`)).status, 404);
    assert.equal(await chatWith(me, other), undefined);
    assert.deepEqual((await me.get("/messages/search?q=before")).body, []);
    assert.equal((await me.post(`/messages/${_id}/pin`)).status, 404);
  }
  const people = (await ben.get("/messages/people?q=ana")).body;
  assert.equal(
    people.some((person) => person._id === ana.id),
    false,
  );
  benSocket.emit("typing:update", { toUserId: ana.id, isTyping: true });
  benSocket.emit("message:read", { withUserId: ana.id });
  await sleep(150);
  assert.equal(
    anaSocket.log.some(({ event }) => event === "typing:update" || event === "message:read"),
    false,
  );
  await ana.post(`/messages/people/${ben.id}/block`, { blocked: false });
  await send(ben, ana, "after the block");
});

test("presence is only shared between people who have talked", async () => {
  await send(ana, ben, "hi");
  const [benSocket, eveSocket] = await Promise.all([ben.socket(), eve.socket()]);
  const anaSocket = await ana.socket();
  assert.deepEqual(await received(anaSocket, "presence:snapshot"), [ben.id]);
  await received(benSocket, "presence:update", ({ userId, online }) => userId === ana.id && online);
  anaSocket.disconnect();
  const left = await received(benSocket, "presence:update", ({ online }) => !online);
  assert.ok(left.lastSeen);
  assert.equal(
    eveSocket.log.some(({ event }) => event === "presence:update"),
    false,
  );
});

test("people are found by name or username, never by email", async () => {
  await ben.patch("/auth/update-user-profile", { username: `ben_${ben.id.slice(-6)}` });
  const find = async (q) =>
    (await ana.get(`/messages/people?q=${encodeURIComponent(q)}`)).body.map(({ _id }) => _id);
  assert.ok((await find(`@ben_${ben.id.slice(-6)}`)).includes(ben.id));
  assert.ok((await find("lee")).length > 0);
  assert.deepEqual(await find(ben.email), []);
  assert.deepEqual(await find(".*"), [], "special characters are plain text");
});

test("accounts from before email verification still work, unverified ones stay hidden", async () => {
  const { default: User } = await import("../../src/models/User.js");
  await User.collection.updateOne({ email: ben.email }, { $unset: { emailVerified: 1 } });
  await User.collection.updateOne({ email: eve.email }, { $set: { emailVerified: false } });
  const find = async (q) => (await ana.get(`/messages/people?q=${q}`)).body.map(({ _id }) => _id);
  await User.updateOne({ email: ben.email }, { fullName: "Legacy Person" });
  assert.deepEqual(await find("legacy"), [ben.id]);
  assert.equal((await find("eve")).includes(eve.id), false);
  const login = await app.client().post("/auth/login", { email: ben.email, password: PASSWORD });
  assert.equal(login.status, 200);
});

test("message search finds parts of words, only in your own chats", async () => {
  await send(ana, ben, "Wonderful afternoon (really)");
  const search = async (who, q) =>
    (await who.get(`/messages/search?q=${encodeURIComponent(q)}`)).body;
  const [hit] = await search(ben, "nderf");
  assert.equal(hit.partner._id, ana.id);
  assert.equal((await search(ana, "(really)")).length, 1);
  assert.deepEqual(await search(eve, "wonderful"), []);
});

test("malformed socket events are ignored and the server keeps running", async () => {
  await send(ana, ben, "hi");
  const [socket, benSocket] = await Promise.all([ana.socket(), ben.socket()]);
  for (const event of ["typing:update", "message:read"])
    for (const payload of [null, undefined, 5, [], { toUserId: { id: "a".repeat(12) } }])
      socket.emit(event, payload);
  socket.emit("typing:update", { toUserId: ben.id, isTyping: true });
  assert.equal((await received(benSocket, "typing:update")).userId, ana.id);
  assert.equal((await fetch(`${app.origin}/health`)).status, 200);
});

test("the health check answers without a database, a session or a rate limit", async () => {
  const response = await fetch(`${app.origin}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("ratelimit"), null);
  assert.equal((await fetch(`${app.origin}/health`, { method: "HEAD" })).status, 200);
  assert.equal((await fetch(`${app.origin}/api/health`)).status, 200);
});

test("sockets need a session", async () => {
  await assert.rejects(app.client().socket(), /UNAUTHENTICATED/);
});

test("conversations are built from messages that existed before the upgrade", async () => {
  await send(ana, ben, "old");
  const newest = await send(ben, ana, "newer");
  await Conversation.deleteMany({});
  const { backfillConversations } = await import("../../src/lib/prepareDatabase.js");
  await backfillConversations();
  assert.equal((await chatWith(ana, ben)).lastMessage._id, newest._id);
  await until(async () => (await Conversation.countDocuments({})) >= 1);
  await send(ana, ben, "still one conversation");
  assert.equal(await Conversation.countDocuments({ participants: ana.id }), 1);
});
