import { Server } from "socket.io";
import { canTalk, hiddenUserIds } from "./lib/access.js";
import { databaseIsReady } from "./lib/db.js";
import { ENV } from "./lib/env.js";
import { logger } from "./lib/logger.js";
import { isOriginAllowed } from "./lib/origin.js";
import { deliverPending, markConversationRead } from "./lib/receipts.js";
import { authenticateToken } from "./lib/session.js";
import { readSchema, typingSchema } from "./lib/validation.js";
import Conversation from "./models/Conversation.js";
import User from "./models/User.js";

const TYPING_INTERVAL_MS = 250;
const userRoom = (userId) => `user:${userId}`;
export const isOnline = (io, userId) => io.sockets.adapter.rooms.has(userRoom(userId));

function readCookie(header = "", name) {
  const pair = header
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${name}=`));
  return pair && decodeURIComponent(pair.slice(name.length + 1));
}

/** People who may see this person's presence: chat partners with no block either way. */
async function audienceOf(userId) {
  const user = await User.findById(userId).select("blockedUsers");
  if (!user) return [];
  const [partners, hidden] = await Promise.all([
    Conversation.partnerIds(userId),
    hiddenUserIds(user),
  ]);
  const hiddenIds = new Set(hidden.map(String));
  return partners.filter((id) => !hiddenIds.has(id));
}

/** Tells two people about each other's presence, for example after their first message. */
export function introduce(io, firstId, secondId, { visible = true } = {}) {
  for (const [viewer, subject] of [
    [firstId, secondId],
    [secondId, firstId],
  ]) {
    io.to(userRoom(viewer)).emit("presence:update", {
      userId: String(subject),
      online: visible && isOnline(io, subject),
    });
  }
}

async function onConnect(io, socket) {
  const { userId } = socket.data;
  const audience = await audienceOf(userId);
  socket.emit(
    "presence:snapshot",
    audience.filter((id) => isOnline(io, id)),
  );
  for (const id of audience) io.to(userRoom(id)).emit("presence:update", { userId, online: true });
  await deliverPending(io, userId);
}

async function onDisconnect(io, socket) {
  const { userId, typingTo } = socket.data;
  if (typingTo) io.to(userRoom(typingTo)).emit("typing:update", { userId, isTyping: false });
  if (isOnline(io, userId)) return; // Another tab is still open.
  const lastSeen = new Date();
  await User.updateOne({ _id: userId }, { $set: { lastSeen } });
  for (const id of await audienceOf(userId))
    io.to(userRoom(id)).emit("presence:update", { userId, online: false, lastSeen });
}

async function onTyping(io, socket, { toUserId, isTyping }) {
  const now = Date.now();
  if (isTyping && now - (socket.data.lastTypingAt || 0) < TYPING_INTERVAL_MS) return;
  socket.data.lastTypingAt = now;
  const { userId } = socket.data;
  if (!(await canTalk(userId, toUserId))) return;
  socket.data.typingTo = isTyping ? toUserId : null;
  io.to(userRoom(toUserId)).emit("typing:update", { userId, isTyping });
}

async function onRead(io, socket, { withUserId }) {
  const { userId } = socket.data;
  if (await canTalk(userId, withUserId)) await markConversationRead(io, userId, withUserId);
}

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: ENV.ALLOWED_ORIGINS, credentials: true },
    // CORS does not cover WebSockets, so the origin is checked here as well.
    allowRequest: ({ headers }, callback) =>
      callback(null, isOriginAllowed(headers.origin, headers.host, ENV.ALLOWED_ORIGINS)),
    maxHttpBufferSize: 10_000,
  });

  io.use(async (socket, next) => {
    try {
      if (!databaseIsReady()) return next(new Error("STARTING"));
      const auth = await authenticateToken(readCookie(socket.handshake.headers.cookie, "jwt"));
      if (!auth) return next(new Error("UNAUTHENTICATED"));
      socket.data.userId = auth.user._id.toString();
      socket.data.sessionId = auth.sessionId;
      return next();
    } catch (error) {
      logger.error("socket_auth_failed", error);
      return next(new Error("STARTING"));
    }
  });

  io.on("connection", (socket) => {
    const run = (event, work) =>
      work().catch((error) => logger.error("socket_event_failed", error, { socketEvent: event }));
    // Ignores payloads that do not match the schema.
    const on = (event, schema, handler) =>
      socket.on(event, (payload) => {
        const result = schema.safeParse(payload);
        if (result.success) run(event, () => handler(io, socket, result.data));
      });

    socket.join([userRoom(socket.data.userId), `session:${socket.data.sessionId}`]);
    // Listeners come before any database work, so nothing sent early is lost.
    on("typing:update", typingSchema, onTyping);
    on("message:read", readSchema, onRead);
    socket.on("disconnect", () => run("disconnect", () => onDisconnect(io, socket)));
    run("connection", () => onConnect(io, socket));
  });

  return io;
}
