import { isSpoofedBot } from "@arcjet/inspect";
import aj from "../lib/arcjet.js";
import { HttpError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export const arcjetProtection = async (req, _res, next) => {
  if (!aj) return next();
  let decision;
  try {
    decision = await aj.protect(req);
  } catch (error) {
    // Arcjet is an extra layer. If its service is down, chat should keep working.
    logger.error("arcjet_failed", error);
    return next();
  }
  if (decision.isDenied()) {
    if (decision.reason.isRateLimit())
      return next(new HttpError(429, "Too many requests. Please try again later."));
    return next(new HttpError(403, "Request blocked by security policy."));
  }
  if (decision.results.some(isSpoofedBot))
    return next(new HttpError(403, "Request blocked by security policy."));
  next();
};
