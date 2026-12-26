import { canTalk, hiddenUserIds } from "../lib/access.js";
import { ENV } from "../lib/env.js";
import { HttpError } from "../lib/errors.js";
import { escapeRegex } from "../lib/text.js";
import {
  blockSchema,
  muteSchema,
  objectId,
  parse,
  reportSchema,
  searchSchema,
} from "../lib/validation.js";
import Report from "../models/Report.js";
import User from "../models/User.js";
import { introduce } from "../socket.js";

// Never includes the email address: other people should not see it.
export const PUBLIC_FIELDS = "fullName profilePic username bio";

async function otherPerson(req) {
  const id = parse(objectId, req.params.id);
  if (req.user._id.equals(id)) throw new HttpError(400, "You cannot do this to yourself");
  if (!(await User.exists({ _id: id }))) throw new HttpError(404, "Person not found");
  return id;
}

/** People are found by searching. There is deliberately no "list every user" endpoint. */
export const findPeople = async (req, res) => {
  const { q } = parse(searchSchema, req.query);
  const term = escapeRegex(q.replace(/^@/, ""));
  const people = await User.find({
    _id: { $nin: [req.user._id, ...(await hiddenUserIds(req.user))] },
    // Accounts from before email verification have no such field and count as verified.
    ...(ENV.EMAIL_VERIFICATION_REQUIRED ? { emailVerified: { $ne: false } } : {}),
    $or: [
      { username: { $regex: `^${term}`, $options: "i" } },
      // Matches the start of any word in the name.
      { fullName: { $regex: `(^|\\s)${term}`, $options: "i" } },
    ],
  })
    .select(PUBLIC_FIELDS)
    .sort({ fullName: 1 })
    .limit(20)
    .lean();
  return res.status(200).json(people);
};

export const getPerson = async (req, res) => {
  const id = parse(objectId, req.params.id);
  if (!(await canTalk(req.user._id, id))) throw new HttpError(404, "This person is unavailable");
  return res.status(200).json(await User.findById(id).select(PUBLIC_FIELDS).lean());
};

export const getBlockedPeople = async (req, res) => {
  const people = await User.find({ _id: { $in: req.user.blockedUsers } })
    .select(PUBLIC_FIELDS)
    .sort({ fullName: 1 })
    .lean();
  return res.status(200).json(people);
};

export const setUserBlocked = async (req, res) => {
  const { blocked } = parse(blockSchema, req.body);
  const id = await otherPerson(req);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { [blocked ? "$addToSet" : "$pull"]: { blockedUsers: id } },
    { returnDocument: "after" },
  );
  const blockedByThem = await User.exists({ _id: id, blockedUsers: req.user._id });
  introduce(req.app.get("io"), req.user._id, id, { visible: !blocked && !blockedByThem });
  return res.status(200).json({ userId: id, blocked, blockedUsers: user.blockedUsers });
};

export const setUserMuted = async (req, res) => {
  const { muted } = parse(muteSchema, req.body);
  const id = await otherPerson(req);
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { [muted ? "$addToSet" : "$pull"]: { mutedUsers: id } },
    { returnDocument: "after" },
  );
  return res.status(200).json({ userId: id, muted, mutedUsers: user.mutedUsers });
};

export const reportUser = async (req, res) => {
  const { reason } = parse(reportSchema, req.body);
  const id = await otherPerson(req);
  await Report.create({ reporterId: req.user._id, reportedUserId: id, reason });
  return res.status(201).json({ message: "Thanks. Your report was received." });
};
