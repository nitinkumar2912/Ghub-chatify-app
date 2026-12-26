import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { ENV } from "./env.js";

/**
 * Render puts Cloudflare in front of the app, so req.ip can be a Cloudflare address that is
 * shared by many visitors. CLIENT_IP_HEADER names the header holding the real visitor address.
 * Only set it when the proxy in front of the app always overwrites that header.
 */
export function clientIp(req) {
  const forwarded = ENV.CLIENT_IP_HEADER && req.get(ENV.CLIENT_IP_HEADER);
  return ipKeyGenerator(forwarded?.trim() || req.ip || "unknown");
}

const emailOf = (req) =>
  typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "";

function limiter({ minutes, limit, message, key = clientIp, ...options }) {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    keyGenerator: key,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message },
    ...options,
  });
}

export const apiLimiter = limiter({
  minutes: 1,
  limit: 300,
  message: "Too many requests. Please slow down.",
});

const LOGIN_MESSAGE = "Too many sign-in attempts. Please wait a few minutes.";
// Two locks: one per device and account, and a looser one per account that a
// distributed attack would hit. Successful sign-ins do not count.
export const loginLimiters = [
  limiter({
    minutes: 15,
    limit: 10,
    message: LOGIN_MESSAGE,
    key: (req) => `${clientIp(req)}|${emailOf(req)}`,
    skipSuccessfulRequests: true,
  }),
  limiter({
    minutes: 15,
    limit: 50,
    message: LOGIN_MESSAGE,
    key: (req) => emailOf(req) || clientIp(req),
    skipSuccessfulRequests: true,
  }),
];

export const signupLimiter = limiter({
  minutes: 60,
  limit: 20,
  message: "Too many accounts created from this network. Please try again later.",
});
export const sessionLimiter = limiter({
  minutes: 15,
  limit: 200,
  message: "Too many requests. Please slow down.",
});
export const emailRequestLimiter = limiter({
  minutes: 60,
  limit: 10,
  message: "Too many email requests. Please try again later.",
});
export const tokenLimiter = limiter({
  minutes: 15,
  limit: 15,
  message: "Too many attempts. Please wait a few minutes.",
});
export const messageLimiter = limiter({
  minutes: 1,
  limit: 120,
  message: "You’re sending requests too quickly. Please slow down.",
  key: (req) => req.user._id.toString(),
});
