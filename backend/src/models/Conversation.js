import mongoose from "mongoose";

/** One document per pair of people. Keeps the chat list fast however many messages exist. */
const conversationSchema = new mongoose.Schema({
  // Both ids in sorted order, so a pair can only ever have one conversation.
  key: { type: String, required: true, unique: true },
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: "Message" },
  lastMessageAt: { type: Date, required: true },
});
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const sortedPair = (first, second) => [first, second].map(String).sort();

/** Records a new message. Returns true when it started the conversation. */
conversationSchema.statics.recordMessage = async function (message) {
  const participants = sortedPair(message.senderId, message.receiverId);
  const result = await this.updateOne(
    { key: participants.join(":") },
    {
      $setOnInsert: { participants },
      $set: { lastMessage: message._id, lastMessageAt: message.createdAt },
    },
    { upsert: true },
  );
  return result.upsertedCount > 0;
};

conversationSchema.statics.partnerIds = async function (userId) {
  const ids = await this.distinct("participants", { participants: userId });
  return ids.map(String).filter((id) => id !== String(userId));
};

export default mongoose.model("Conversation", conversationSchema);
