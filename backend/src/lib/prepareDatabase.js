import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Report from "../models/Report.js";
import Session from "../models/Session.js";
import User from "../models/User.js";
import { logger } from "./logger.js";

/** Builds one conversation per pair of people from messages sent before conversations existed. */
export async function backfillConversations() {
  if (await Conversation.estimatedDocumentCount()) return;
  await Message.aggregate([
    { $sort: { createdAt: 1, _id: 1 } },
    {
      $project: {
        createdAt: 1,
        participants: {
          $cond: [
            { $lt: ["$senderId", "$receiverId"] },
            ["$senderId", "$receiverId"],
            ["$receiverId", "$senderId"],
          ],
        },
      },
    },
    {
      $group: {
        _id: "$participants",
        lastMessage: { $last: "$_id" },
        lastMessageAt: { $last: "$createdAt" },
      },
    },
    {
      $project: {
        _id: 0,
        participants: "$_id",
        key: {
          $concat: [
            { $toString: { $arrayElemAt: ["$_id", 0] } },
            ":",
            { $toString: { $arrayElemAt: ["$_id", 1] } },
          ],
        },
        lastMessage: 1,
        lastMessageAt: 1,
      },
    },
    { $merge: { into: Conversation.collection.name, on: "key", whenMatched: "keepExisting" } },
  ]).allowDiskUse(true);
}

/** Safe to run on every start: indexes that already exist are left alone. */
export async function prepareDatabase() {
  for (const model of [User, Session, Message, Conversation, Report]) {
    try {
      await model.createIndexes();
    } catch (error) {
      logger.error("index_creation_failed", error, { model: model.modelName });
    }
  }
  try {
    await backfillConversations();
  } catch (error) {
    logger.error("conversation_backfill_failed", error);
  }
  logger.info("database_ready");
}
