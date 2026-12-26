import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import Session from "../models/Session.js";
import User from "../models/User.js";
import { ENV } from "./env.js";
import { logger } from "./logger.js";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// Two tabs can send the same refresh token at the same moment. Within this window the
// slower one is a normal race; after it, reuse means the token was probably stolen.
const REUSE_GRACE_MS = 30 * 1000;

const cookieBase = {
  httpOnly: true,
  secure: ENV.isProduction,
  sameSite: ENV.COOKIE_SAME_SITE,
};
const accessCookie = { ...cookieBase, path: "/" };
const refreshCookie = { ...cookieBase, path: "/api/auth" };

export const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");

export function createOpaqueToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

function setAccessCookie(res, session) {
  const token = jwt.sign(
    { userId: session.userId.toString(), sid: session._id.toString() },
    ENV.JWT_SECRET,
    { expiresIn: ACCESS_TTL_SECONDS, algorithm: "HS256" },
  );
  res.cookie("jwt", token, { ...accessCookie, maxAge: ACCESS_TTL_SECONDS * 1000 });
}

function setRefreshCookie(res, token) {
  res.cookie("refreshToken", token, { ...refreshCookie, maxAge: REFRESH_TTL_MS });
}

export function clearAuthCookies(res) {
  res.clearCookie("jwt", accessCookie);
  res.clearCookie("refreshToken", refreshCookie);
}

export async function createSession(user, res) {
  const { token, tokenHash } = createOpaqueToken();
  const session = await Session.create({
    userId: user._id,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });
  setAccessCookie(res, session);
  setRefreshCookie(res, token);
  return session;
}

/** Verifies an access token and its session. Returns { user, sessionId } or null. */
export async function authenticateToken(token) {
  if (!token) return null;
  let claims;
  try {
    claims = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return null;
  }
  if (!claims.sid) return null;
  const [session, user] = await Promise.all([
    Session.exists({
      _id: claims.sid,
      userId: claims.userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }),
    User.findById(claims.userId).select("-password"),
  ]);
  return session && user ? { user, sessionId: claims.sid } : null;
}

/**
 * Swaps the refresh token for a new one. The session id stays the same, so logging out
 * can still find every socket that was opened earlier in this session.
 */
export async function refreshSession(refreshToken, res) {
  if (!refreshToken) return null;
  const now = new Date();
  const currentHash = hashToken(refreshToken);
  const next = createOpaqueToken();
  let session = await Session.findOneAndUpdate(
    { tokenHash: currentHash, revokedAt: null, expiresAt: { $gt: now } },
    {
      $set: {
        tokenHash: next.tokenHash,
        previousTokenHash: currentHash,
        rotatedAt: now,
        expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
      },
    },
    { returnDocument: "after" },
  );

  if (session) {
    setRefreshCookie(res, next.token);
  } else {
    session = await Session.findOne({ previousTokenHash: currentHash, revokedAt: null });
    if (!session) return null;
    if (now - session.rotatedAt > REUSE_GRACE_MS) {
      await Session.updateOne({ _id: session._id }, { $set: { revokedAt: now } });
      logger.warn("refresh_token_reuse", { userId: session.userId.toString() });
      return null;
    }
    // The winning request already sent the new refresh cookie to this browser.
  }

  const user = await User.findById(session.userId).select("-password");
  if (!user) return null;
  setAccessCookie(res, session);
  return { user, sessionId: session._id.toString() };
}

/** Revokes the session behind the given cookies and returns its id. */
export async function revokeSession({ refreshToken, accessToken }) {
  const matches = [];
  if (refreshToken) {
    const hash = hashToken(refreshToken);
    matches.push({ tokenHash: hash }, { previousTokenHash: hash });
  }
  if (accessToken) {
    try {
      const { sid } = jwt.verify(accessToken, ENV.JWT_SECRET, {
        algorithms: ["HS256"],
        ignoreExpiration: true,
      });
      if (sid) matches.push({ _id: sid });
    } catch {
      // A malformed access cookie is still cleared by the caller.
    }
  }
  if (!matches.length) return null;
  const session = await Session.findOneAndUpdate(
    { $or: matches },
    { $set: { revokedAt: new Date() } },
  );
  return session?._id.toString() ?? null;
}

export const revokeAllSessions = (userId, { except } = {}) =>
  Session.updateMany(
    { userId, revokedAt: null, ...(except ? { _id: { $ne: except } } : {}) },
    { $set: { revokedAt: new Date() } },
  );
