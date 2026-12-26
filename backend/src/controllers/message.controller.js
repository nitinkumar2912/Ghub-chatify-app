import { z } from "zod";
import { canTalk, hiddenUserIds } from "../lib/access.js";
import { HttpError } from "../lib/errors.js";
import { deleteImage, uploadImage } from "../lib/images.js";
import { escapeRegex } from "../lib/text.js";
import {
  editMessageSchema,
  messageSchema,
  objectId,
  paginationSchema,
  parse,
  reactionSchema,
  searchSchema,
} from "../lib/validation.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { introduce, isOnline } from "../socket.js";
import { PUBLIC_FIELDS } from "./people.controller.js";

const REPLY_PREVIEW = { path: "replyTo", select: "text image senderId deletedAt" };
const CHATS_PER_PAGE = 30;
const chatsQuerySchema = z.object({ before: z.iso.datetime().optional() });

const betweenUsers = (first, second) => ({
  $or: [
    { senderId: first, receiverId: second },
    { senderId: second, receiverId: first },
  ],
});

async function requireOpenConversation(userId, otherUserId) {
  if (!(await canTalk(userId, otherUserId)))
    throw new HttpError(404, "This person is unavailable", "UNAVAILABLE");
}

/** Newest first in the database, oldest first in the response, 50 at a time. */
export const getMessages = async (req, res) => {
  const me = req.user._id;
  const otherUserId = parse(objectId, req.params.id);
  const { cursor, limit } = parse(paginationSchema, req.query);
  await requireOpenConversation(me, otherUserId);

  const filter = betweenUsers(me, otherUserId);
  if (cursor) {
    const from = await Message.findOne({ _id: cursor, ...betweenUsers(me, otherUserId) })
      .select("createdAt")
      .lean();
    if (!from) throw new HttpError(400, "Invalid message cursor");
    filter.$and = [
      {
        $or: [
          { createdAt: { $lt: from.createdAt } },
          { createdAt: from.createdAt, _id: { $lt: from._id } },
        ],
      },
    ];
  }
  const found = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate(REPLY_PREVIEW)
    .lean();
  const hasMore = found.length > limit;
  const messages = found.slice(0, limit).reverse();
  return res.status(200).json({ messages, hasMore, nextCursor: hasMore ? messages[0]._id : null });
};

export const getPinnedMessages = async (req, res) => {
  const otherUserId = parse(objectId, req.params.id);
  await requireOpenConversation(req.user._id, otherUserId);
  const messages = await Message.find({
    ...betweenUsers(req.user._id, otherUserId),
    isPinned: true,
    deletedAt: null,
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return res.status(200).json(messages);
};

export const sendMessage = async (req, res) => {
  const receiverId = parse(objectId, req.params.id);
  const { text, image, clientMessageId, replyTo } = parse(messageSchema, req.body);
  const senderId = req.user._id;
  if (!text && !image) throw new HttpError(400, "Write a message or choose an image");
  if (senderId.equals(receiverId)) throw new HttpError(400, "You cannot message yourself");
  await requireOpenConversation(senderId, receiverId);

  // The app retries with the same id after a network failure, so a message is stored once.
  const findExisting = () =>
    clientMessageId &&
    Message.findOne({ senderId, receiverId, clientMessageId }).populate(REPLY_PREVIEW).lean();
  const existing = await findExisting();
  if (existing) return res.status(200).json(existing);

  if (replyTo && !(await Message.exists({ _id: replyTo, ...betweenUsers(senderId, receiverId) })))
    throw new HttpError(400, "Reply target is not in this conversation");

  const imageUrl = image ? await uploadImage(image, "messages") : undefined;
  const io = req.app.get("io");
  let message;
  try {
    message = await Message.create({
      senderId,
      receiverId,
      text,
      image: imageUrl,
      clientMessageId,
      replyTo: replyTo || null,
      deliveredAt: isOnline(io, receiverId) ? new Date() : null,
    });
  } catch (error) {
    await deleteImage(imageUrl);
    const duplicate = error.code === 11000 && (await findExisting());
    if (duplicate) return res.status(200).json(duplicate);
    throw error;
  }

  const isFirstMessage = await Conversation.recordMessage(message);
  await message.populate(REPLY_PREVIEW);
  const payload = message.toObject();
  const recipient = await User.findById(receiverId).select(`${PUBLIC_FIELDS} lastSeen`).lean();
  const { _id, fullName, profilePic, username, bio } = req.user;
  // "partner" is the other person from the point of view of whoever receives the event,
  // so a chat can appear in the list even if they have never talked before.
  io.to(`user:${receiverId}`).emit("message:new", {
    ...payload,
    partner: { _id, fullName, profilePic, username, bio },
  });
  io.to(`user:${senderId}`).emit("message:new", { ...payload, partner: recipient });
  if (isFirstMessage) introduce(io, senderId, receiverId);
  return res.status(201).json(payload);
};

export const getChats = async (req, res) => {
  const { before } = parse(chatsQuerySchema, req.query);
  const me = req.user._id;
  const hidden = await hiddenUserIds(req.user);
  const conversations = await Conversation.find({
    participants: hidden.length ? { $eq: me, $nin: hidden } : me,
    ...(before ? { lastMessageAt: { $lt: new Date(before) } } : {}),
  })
    .sort({ lastMessageAt: -1 })
    .limit(CHATS_PER_PAGE + 1)
    .populate("lastMessage")
    .populate("participants", `${PUBLIC_FIELDS} lastSeen`)
    .lean();
  const page = conversations.slice(0, CHATS_PER_PAGE);

  const unread = await Message.aggregate([
    { $match: { receiverId: me, isRead: false, deletedAt: null } },
    { $group: { _id: "$senderId", count: { $sum: 1 } } },
  ]);
  const unreadBySender = new Map(unread.map(({ _id, count }) => [_id.toString(), count]));

  const chats = page.flatMap(({ participants, lastMessage }) => {
    const partner = participants.find((person) => !person._id.equals(me));
    if (!partner) return [];
    return [{ ...partner, lastMessage, unreadCount: unreadBySender.get(String(partner._id)) || 0 }];
  });
  return res.status(200).json({
    chats,
    nextBefore: conversations.length > CHATS_PER_PAGE ? page.at(-1).lastMessageAt : null,
  });
};

export const searchMessages = async (req, res) => {
  const { q } = parse(searchSchema, req.query);
  const me = req.user._id;
  const hidden = await hiddenUserIds(req.user);
  const messages = await Message.find({
    $or: [
      { senderId: me, receiverId: { $nin: hidden } },
      { receiverId: me, senderId: { $nin: hidden } },
    ],
    deletedAt: null,
    text: { $regex: escapeRegex(q), $options: "i" },
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate("senderId receiverId", PUBLIC_FIELDS)
    .maxTimeMS(5000)
    .lean();
  return res.status(200).json(
    messages.map(({ senderId, receiverId, ...message }) => ({
      ...message,
      senderId: senderId?._id,
      receiverId: receiverId?._id,
      partner: senderId?._id.equals(me) ? receiverId : senderId,
    })),
  );
};

/** Loads a live message, but only for someone who is part of an open conversation. */
async function requireMessage(req, { ownOnly = false } = {}) {
  const messageId = parse(objectId, req.params.messageId);
  const me = req.user._id;
  const message = await Message.findOne({
    _id: messageId,
    deletedAt: null,
    ...(ownOnly ? { senderId: me } : { $or: [{ senderId: me }, { receiverId: me }] }),
  });
  if (!message || !(await canTalk(message.senderId, message.receiverId)))
    throw new HttpError(404, "Message not found");
  return message;
}

/** Applies one atomic change, so two people reacting at once cannot overwrite each other. */
async function updateAndBroadcast(req, res, messageId, update, options) {
  const message = await Message.findOneAndUpdate({ _id: messageId, deletedAt: null }, update, {
    returnDocument: "after",
    ...options,
  })
    .populate(REPLY_PREVIEW)
    .lean();
  if (!message) throw new HttpError(404, "Message not found");
  req.app
    .get("io")
    .to([`user:${message.senderId}`, `user:${message.receiverId}`])
    .emit("message:updated", message);
  return res.status(200).json(message);
}

export const editMessage = async (req, res) => {
  const { text } = parse(editMessageSchema, req.body);
  const { _id } = await requireMessage(req, { ownOnly: true });
  return updateAndBroadcast(req, res, _id, { $set: { text, editedAt: new Date() } });
};

export const deleteMessage = async (req, res) => {
  const { _id, image } = await requireMessage(req, { ownOnly: true });
  await updateAndBroadcast(req, res, _id, {
    $set: { text: "", deletedAt: new Date(), reactions: [], isPinned: false },
    $unset: { image: 1, editedAt: 1 },
  });
  await deleteImage(image);
};

export const toggleReaction = async (req, res) => {
  const { emoji } = parse(reactionSchema, req.body);
  const { _id, reactions } = await requireMessage(req);
  // $pull matches on the fields given, so the sub-document id is not needed.
  const mine = { userId: req.user._id, emoji };
  const exists = reactions.some(
    (reaction) => reaction.userId.equals(mine.userId) && reaction.emoji === emoji,
  );
  return updateAndBroadcast(req, res, _id, {
    [exists ? "$pull" : "$push"]: { reactions: mine },
  });
};

export const togglePin = async (req, res) => {
  const { _id } = await requireMessage(req);
  return updateAndBroadcast(req, res, _id, [{ $set: { isPinned: { $not: "$isPinned" } } }], {
    updatePipeline: true,
  });
};
