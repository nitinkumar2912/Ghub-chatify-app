import bcrypt from "bcryptjs";
import {
  sendAccountExistsEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendWelcomeEmail,
} from "../Emails/emailHandlers.js";
import { emailIsConfigured, ENV } from "../lib/env.js";
import { HttpError } from "../lib/errors.js";
import { deleteImage, uploadImage } from "../lib/images.js";
import {
  authenticateToken,
  clearAuthCookies,
  createOpaqueToken,
  createSession,
  hashToken,
  refreshSession,
  revokeAllSessions,
  revokeSession,
} from "../lib/session.js";
import {
  changePasswordSchema,
  emailSchema,
  loginSchema,
  parse,
  profilePicSchema,
  profileSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
} from "../lib/validation.js";
import User from "../models/User.js";

const BCRYPT_COST = 12;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const EMAIL_COOLDOWN_MS = 60 * 1000;
// Compared against when no account matches, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync("no-account-uses-this-password", BCRYPT_COST);

const publicUser = (user) => ({
  _id: user._id,
  fullName: user.fullName,
  email: user.email,
  emailVerified: Boolean(user.emailVerified),
  profilePic: user.profilePic,
  username: user.username,
  bio: user.bio,
  notificationPrefs: user.notificationPrefs,
  mutedUsers: user.mutedUsers || [],
  blockedUsers: user.blockedUsers || [],
  createdAt: user.createdAt,
});

const clientLink = (path, token) =>
  `${ENV.CLIENT_URL}${path}${token ? `?token=${encodeURIComponent(token)}` : ""}`;
const inCooldown = (sentAt) => sentAt && Date.now() - sentAt.getTime() < EMAIL_COOLDOWN_MS;
// The mailer has already logged the failure, and the caller must not reveal it.
const inBackground = (promise) => promise.catch(() => {});

async function issueVerification(user) {
  const { token, tokenHash } = createOpaqueToken();
  user.emailVerificationTokenHash = tokenHash;
  user.emailVerificationExpiresAt = new Date(Date.now() + VERIFY_TTL_MS);
  user.verificationSentAt = new Date();
  await user.save();
  return clientLink("/verify-email", token);
}

export const signup = async (req, res) => {
  const { fullName, email, password } = parse(signupSchema, req.body);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const existing = await User.findOne({ email }).select("+verificationSentAt");

  if (!ENV.EMAIL_VERIFICATION_REQUIRED) {
    if (existing) throw new HttpError(409, "An account with this email already exists");
    const user = await User.create({
      fullName,
      email,
      password: passwordHash,
      emailVerified: false,
    });
    await createSession(user, res);
    if (emailIsConfigured())
      inBackground(issueVerification(user).then((url) => sendVerificationEmail(user, url)));
    return res.status(201).json(publicUser(user));
  }

  // The answer is the same whether or not the address is taken. Only its owner,
  // who can read the inbox, finds out.
  const answer = () => res.status(202).json({ requiresEmailVerification: true, email });
  if (inCooldown(existing?.verificationSentAt)) return answer();

  const user = existing || new User({ email, emailVerified: false });
  try {
    if (existing?.emailVerified) {
      user.verificationSentAt = new Date();
      await user.save();
      await sendAccountExistsEmail(user, clientLink("/login"));
    } else {
      user.fullName = fullName;
      user.password = passwordHash;
      await sendVerificationEmail(user, await issueVerification(user));
    }
  } catch (error) {
    if (error.code === 11000) return answer();
    // Let the person try again straight away.
    await User.updateOne({ email }, { $unset: { verificationSentAt: 1 } });
    throw new HttpError(
      503,
      "We could not send the verification email. Please try again in a moment.",
      "EMAIL_SEND_FAILED",
    );
  }
  return answer();
};

export const login = async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  const user = await User.findOne({ email });
  const passwordMatches = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  if (!user || !passwordMatches) throw new HttpError(401, "Invalid email or password");
  if (ENV.EMAIL_VERIFICATION_REQUIRED && !user.emailVerified) {
    throw new HttpError(403, "Please verify your email before signing in", "EMAIL_NOT_VERIFIED");
  }
  await createSession(user, res);
  return res.status(200).json(publicUser(user));
};

/**
 * Asking for the password proves that the person who owns the inbox is also the person who
 * signed up. Otherwise someone could register your address with their own password and wait
 * for you to click the link.
 */
export const verifyEmail = async (req, res) => {
  const { token, password } = parse(verifyEmailSchema, req.body);
  const user = await User.findOne({
    emailVerificationTokenHash: hashToken(token),
    emailVerificationExpiresAt: { $gt: new Date() },
    emailVerified: false,
  });
  if (!user) {
    throw new HttpError(400, "This link has expired or was already used", "LINK_INVALID");
  }
  if (!(await bcrypt.compare(password, user.password))) {
    throw new HttpError(
      401,
      "That is not the password used for this signup. If you never signed up, create your account again.",
    );
  }
  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  await user.save();
  await createSession(user, res);
  if (emailIsConfigured()) inBackground(sendWelcomeEmail(user, ENV.CLIENT_URL));
  return res.status(200).json(publicUser(user));
};

export const resendVerification = async (req, res) => {
  const { email } = parse(emailSchema, req.body);
  const user = await User.findOne({ email, emailVerified: false }).select("+verificationSentAt");
  if (user && !inCooldown(user.verificationSentAt)) {
    inBackground(issueVerification(user).then((url) => sendVerificationEmail(user, url)));
  }
  return res
    .status(202)
    .json({ message: "If the account needs verification, a link is on its way." });
};

export const requestPasswordReset = async (req, res) => {
  const { email } = parse(emailSchema, req.body);
  const user = await User.findOne({ email }).select("+passwordResetSentAt");
  if (user && !inCooldown(user.passwordResetSentAt)) {
    const { token, tokenHash } = createOpaqueToken();
    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpiresAt = new Date(Date.now() + RESET_TTL_MS);
    user.passwordResetSentAt = new Date();
    await user.save();
    inBackground(sendPasswordResetEmail(user, clientLink("/reset-password", token)));
  }
  return res
    .status(202)
    .json({ message: "If an account matches that address, a reset link is on its way." });
};

export const resetPassword = async (req, res) => {
  const { token, password } = parse(resetPasswordSchema, req.body);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  // One atomic update, so the same link cannot be used twice at the same moment.
  const user = await User.findOneAndUpdate(
    { passwordResetTokenHash: hashToken(token), passwordResetExpiresAt: { $gt: new Date() } },
    {
      // Opening the link also proves that the address is theirs.
      $set: { password: passwordHash, emailVerified: true },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
    },
  );
  if (!user) throw new HttpError(400, "This link has expired or was already used", "LINK_INVALID");
  await revokeAllSessions(user._id);
  req.app.get("io").in(`user:${user._id}`).disconnectSockets(true);
  clearAuthCookies(res);
  return res
    .status(200)
    .json({ message: "Password updated. Please sign in with your new password." });
};

export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
  const user = await User.findById(req.user._id).select("password");
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new HttpError(400, "Your current password is not correct");
  }
  user.password = await bcrypt.hash(newPassword, BCRYPT_COST);
  await user.save();
  await revokeAllSessions(user._id, { except: req.sessionId });
  req.app
    .get("io")
    .in(`user:${user._id}`)
    .except(`session:${req.sessionId}`)
    .disconnectSockets(true);
  return res.status(200).json({ message: "Password changed. Other devices were signed out." });
};

/** One call that tells the app who is signed in, refreshing the session if needed. */
export const getSession = async (req, res) => {
  const auth =
    (await authenticateToken(req.cookies?.jwt)) ||
    (await refreshSession(req.cookies?.refreshToken, res));
  if (!auth && (req.cookies?.jwt || req.cookies?.refreshToken)) clearAuthCookies(res);
  return res.status(200).json({ user: auth ? publicUser(auth.user) : null });
};

export const refresh = async (req, res) => {
  const auth = await refreshSession(req.cookies?.refreshToken, res);
  if (!auth) {
    clearAuthCookies(res);
    throw new HttpError(401, "Session expired. Please sign in again.", "UNAUTHENTICATED");
  }
  return res.status(204).end();
};

export const logout = async (req, res) => {
  clearAuthCookies(res);
  const sessionId = await revokeSession({
    refreshToken: req.cookies?.refreshToken,
    accessToken: req.cookies?.jwt,
  });
  if (sessionId) req.app.get("io").in(`session:${sessionId}`).disconnectSockets(true);
  return res.status(200).json({ message: "Logged out successfully" });
};

export const logoutEverywhere = async (req, res) => {
  await revokeAllSessions(req.user._id);
  req.app.get("io").in(`user:${req.user._id}`).disconnectSockets(true);
  clearAuthCookies(res);
  return res.status(200).json({ message: "Signed out on every device" });
};

export const updateProfilePic = async (req, res) => {
  const { profilePic } = parse(profilePicSchema, req.body);
  const url = await uploadImage(profilePic, "avatars", { width: 512, height: 512, crop: "limit" });
  const previous = await User.findByIdAndUpdate(req.user._id, { $set: { profilePic: url } });
  inBackground(deleteImage(previous?.profilePic));
  return res.status(200).json(publicUser(await User.findById(req.user._id)));
};

export const updateProfile = async (req, res) => {
  const { notificationPrefs, username, ...rest } = parse(profileSchema, req.body);
  const set = { ...rest };
  for (const [key, value] of Object.entries(notificationPrefs || {}))
    set[`notificationPrefs.${key}`] = value;
  if (username) set.username = username;

  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (username === "") update.$unset = { username: 1 };
  if (!Object.keys(update).length) throw new HttpError(400, "No changes to save");

  try {
    const user = await User.findByIdAndUpdate(req.user._id, update, {
      returnDocument: "after",
      runValidators: true,
    });
    return res.status(200).json(publicUser(user));
  } catch (error) {
    if (error.code === 11000) throw new HttpError(409, "That username is already taken");
    throw error;
  }
};
