import { sendEmail } from "../lib/mailer.js";
import { renderEmail } from "./emailTemplates.js";

export const sendVerificationEmail = (user, url) =>
  sendEmail("verification", {
    to: user.email,
    ...renderEmail({
      subject: "Confirm your mingle email",
      title: "Confirm your email",
      name: user.fullName,
      body: "Open the link and enter the password you chose to finish setting up your account. The link works once and expires in 24 hours.",
      action: { url, label: "Verify email" },
      footnote:
        "If you did not create this account, ignore this email. Nobody can use the account without this link.",
    }),
  });

export const sendAccountExistsEmail = (user, url) =>
  sendEmail("account_exists", {
    to: user.email,
    ...renderEmail({
      subject: "You already have a mingle account",
      title: "You already have an account",
      name: user.fullName,
      body: "Someone, probably you, tried to sign up with this email address. You can sign in with your existing password, or reset it from the sign-in page.",
      action: { url, label: "Sign in" },
      footnote: "If this was not you, there is nothing to do. Your account has not changed.",
    }),
  });

export const sendPasswordResetEmail = (user, url) =>
  sendEmail("password_reset", {
    to: user.email,
    ...renderEmail({
      subject: "Reset your mingle password",
      title: "Reset your password",
      name: user.fullName,
      body: "We received a request to reset your mingle password. The link works once and expires in one hour.",
      action: { url, label: "Choose a new password" },
      footnote:
        "If you did not request a reset, ignore this email. Your password will stay the same.",
    }),
  });

export const sendWelcomeEmail = (user, url) =>
  sendEmail("welcome", {
    to: user.email,
    ...renderEmail({
      subject: "Welcome to mingle",
      title: "Welcome to mingle",
      name: user.fullName,
      body: "Your space is ready. Find your people, share a moment, and pick up the conversation whenever you’re ready.",
      action: { url, label: "Open mingle" },
    }),
  });
