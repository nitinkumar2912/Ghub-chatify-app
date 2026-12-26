import User from "../models/User.js";

/** True when both people exist and neither has blocked the other. */
export async function canTalk(firstId, secondId) {
  if (String(firstId) === String(secondId)) return false;
  const matches = await User.countDocuments({
    $or: [
      { _id: firstId, blockedUsers: { $ne: secondId } },
      { _id: secondId, blockedUsers: { $ne: firstId } },
    ],
  });
  return matches === 2;
}

/** Ids this person must not see: people they blocked and people who blocked them. */
export async function hiddenUserIds(user) {
  const blockedBy = await User.distinct("_id", { blockedUsers: user._id });
  return [...(user.blockedUsers || []), ...blockedBy];
}
