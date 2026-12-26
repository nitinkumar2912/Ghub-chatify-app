import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
// Tests pass everything they need explicitly and must never pick up a real .env file.
if (NODE_ENV !== "test") {
  dotenv.config({
    path: path.join(backendDirectory, isProduction ? ".env" : ".env.development"),
    quiet: true,
  });
}

const env = process.env;
const flag = (value, fallback) => (value ? value.trim().toLowerCase() === "true" : fallback);
const isLocalUrl = (url) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url);

/**
 * Email links are built from this address. Render tells us the public URL of the service, so a
 * CLIENT_URL that is missing or still points at localhost cannot break links in production.
 */
function resolveClientUrls() {
  const configured = (env.CLIENT_URL || "")
    .split(",")
    .map((url) => url.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const usable = isProduction ? configured.filter((url) => !isLocalUrl(url)) : configured;
  if (usable.length) return usable;
  if (env.RENDER_EXTERNAL_URL) return [env.RENDER_EXTERNAL_URL.replace(/\/+$/, "")];
  return configured.length ? configured : ["http://localhost:5173"];
}

const clientUrls = resolveClientUrls();

export const ENV = {
  NODE_ENV,
  isProduction,
  PORT: Number(env.PORT || 3000),
  MONGO_URI: env.MONGO_URI,
  JWT_SECRET: env.JWT_SECRET,
  CLIENT_URL: clientUrls[0],
  ALLOWED_ORIGINS: clientUrls,
  COOKIE_SAME_SITE: env.COOKIE_SAME_SITE || "lax",
  EMAIL_VERIFICATION_REQUIRED: flag(env.EMAIL_VERIFICATION_REQUIRED, isProduction),
  // Render always runs behind Cloudflare, which overwrites this header on every request.
  CLIENT_IP_HEADER: env.CLIENT_IP_HEADER ?? (env.RENDER ? "cf-connecting-ip" : ""),
  BREVO_API_KEY: env.BREVO_API_KEY,
  RESEND_API_KEY: env.RESEND_API_KEY,
  EMAIL_FROM: env.EMAIL_FROM,
  EMAIL_FROM_NAME: env.EMAIL_FROM_NAME || "mingle",
  CLOUDINARY_CLOUD_NAME: env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: env.CLOUDINARY_API_SECRET,
  ARCJET_KEY: env.ARCJET_KEY,
};

export const emailIsConfigured = () =>
  Boolean(ENV.EMAIL_FROM && (ENV.BREVO_API_KEY || ENV.RESEND_API_KEY));

/** Throws when the app cannot run at all. Returns warnings for things that will misbehave. */
export function checkEnvironment() {
  const missing = ["MONGO_URI", "JWT_SECRET"].filter((key) => !ENV[key]);
  if (missing.length) {
    throw new Error(`Missing required backend environment variables: ${missing.join(", ")}`);
  }
  if (!isProduction) return [];

  if (ENV.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production");
  }
  if (ENV.EMAIL_VERIFICATION_REQUIRED && !emailIsConfigured()) {
    throw new Error(
      "Email verification is on, so EMAIL_FROM and BREVO_API_KEY or RESEND_API_KEY are required",
    );
  }

  const warnings = [];
  if (!ENV.BREVO_API_KEY && /@resend\.dev$/i.test(ENV.EMAIL_FROM || "")) {
    warnings.push(
      "EMAIL_FROM uses resend.dev. Resend only delivers those emails to your own Resend account address. Verify a domain in Resend, or set BREVO_API_KEY with a verified sender.",
    );
  }
  if (isLocalUrl(ENV.CLIENT_URL)) {
    warnings.push("CLIENT_URL points at localhost, so links in emails will not work.");
  }
  return warnings;
}
