import { Resend } from "resend";
import { emailIsConfigured, ENV } from "./env.js";
import { logger } from "./logger.js";

const TIMEOUT_MS = 10_000;

// Both providers are called over HTTPS. Render's free plan blocks the SMTP ports
// (25, 465, 587), so an SMTP library such as Nodemailer would time out there.
async function sendWithBrevo({ to, subject, html, text }) {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": ENV.BREVO_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { email: ENV.EMAIL_FROM, name: ENV.EMAIL_FROM_NAME },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Brevo ${response.status}: ${body.message || "rejected"}`);
  return body.messageId;
}

let resend;
async function sendWithResend({ to, subject, html, text }) {
  resend ||= new Resend(ENV.RESEND_API_KEY);
  const { data, error } = await resend.emails.send({
    from: `${ENV.EMAIL_FROM_NAME} <${ENV.EMAIL_FROM}>`,
    to,
    subject,
    html,
    text,
  });
  if (error) throw new Error(`Resend: ${error.message || "rejected"}`);
  return data?.id;
}

/** Resolves once the provider has accepted the email, and throws when it has not. */
export async function sendEmail(kind, message) {
  if (!emailIsConfigured()) {
    if (ENV.isProduction) throw new Error("Email service is not configured");
    // Local development without a provider: the link is printed instead of sent.
    logger.info("email_not_sent_dev", { kind, to: message.to, text: message.text });
    return;
  }
  const provider = ENV.BREVO_API_KEY ? "brevo" : "resend";
  try {
    const id = await (provider === "brevo" ? sendWithBrevo(message) : sendWithResend(message));
    logger.info("email_sent", { kind, provider, id });
  } catch (error) {
    logger.error("email_failed", error, { kind, provider });
    throw error;
  }
}
