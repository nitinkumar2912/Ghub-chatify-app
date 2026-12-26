import Message from "../models/Message.js";

/** Marks everything readerId received from senderId as read, and tells both sides. */
export async function markConversationRead(io, readerId, senderId) {
  const unread = { senderId, receiverId: readerId, isRead: false };
  const messageIds = (await Message.find(unread).select("_id").lean()).map(({ _id }) => _id);
  if (messageIds.length) {
    const readAt = new Date();
    await Message.updateMany(
      { _id: { $in: messageIds }, isRead: false },
      // A pipeline, so the original delivery time is kept when there is one.
      [{ $set: { isRead: true, readAt, deliveredAt: { $ifNull: ["$deliveredAt", readAt] } } }],
      { updatePipeline: true },
    );
    io.to(`user:${senderId}`).emit("message:read", { messageIds, readAt });
  }
  // The reader's other tabs clear their unread badge.
  io.to(`user:${readerId}`).emit("conversation:read", { withUserId: String(senderId) });
}

/** Marks messages that were waiting for this person as delivered. */
export async function deliverPending(io, userId) {
  const pending = await Message.find({ receiverId: userId, deliveredAt: null })
    .select("_id senderId")
    .limit(500)
    .lean();
  if (!pending.length) return;
  const deliveredAt = new Date();
  await Message.updateMany(
    { _id: { $in: pending.map(({ _id }) => _id) }, deliveredAt: null },
    { $set: { deliveredAt } },
  );
  const bySender = Map.groupBy(pending, ({ senderId }) => senderId.toString());
  for (const [senderId, messages] of bySender) {
    io.to(`user:${senderId}`).emit("message:delivered", {
      messageIds: messages.map(({ _id }) => _id),
      deliveredAt,
    });
  }
}
