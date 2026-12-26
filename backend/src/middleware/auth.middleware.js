import { asyncHandler } from "../lib/asyncHandler.js";
import { HttpError } from "../lib/errors.js";
import { authenticateToken } from "../lib/session.js";

export const protectRoute = asyncHandler(async (req, _res, next) => {
  const auth = await authenticateToken(req.cookies?.jwt);
  if (!auth) throw new HttpError(401, "Please sign in again", "UNAUTHENTICATED");
  req.user = auth.user;
  req.sessionId = auth.sessionId;
  next();
});
