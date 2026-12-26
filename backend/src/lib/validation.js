import { z } from "zod";
import { HttpError } from "./errors.js";

const email = z
  .string("Email is required")
  .trim()
  .toLowerCase()
  .max(254)
  .email("Enter a valid email address");
const password = z
  .string("Password is required")
  .min(1, "Password is required")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long");
const newPassword = password.min(10, "Password must be at least 10 characters");
const linkToken = z.string("This link is invalid").min(20).max(100);
// Lower-casing matters: ids are compared as strings and used as socket room names.
export const objectId = z
  .string("Invalid id")
  .regex(/^[a-f\d]{24}$/i, "Invalid id")
  .toLowerCase();

export const signupSchema = z.object({
  fullName: z.string("Name is required").trim().min(1, "Name is required").max(60),
  email,
  password: newPassword,
});
export const loginSchema = z.object({ email, password });
export const emailSchema = z.object({ email });
export const verifyEmailSchema = z.object({ token: linkToken, password });
export const resetPasswordSchema = z.object({ token: linkToken, password: newPassword });
export const changePasswordSchema = z.object({ currentPassword: password, newPassword });

export const profileSchema = z
  .object({
    fullName: z.string().trim().min(1, "Name must be between 1 and 60 characters").max(60),
    bio: z.string().trim().max(200, "Bio must be under 200 characters"),
    // An empty string removes the username.
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^(?:[a-z0-9_]{3,30})?$/,
        "Username must be 3-30 characters (letters, numbers, underscores)",
      ),
    notificationPrefs: z
      .object({ sound: z.boolean(), desktop: z.boolean(), messagePreview: z.boolean() })
      .partial(),
  })
  .partial();

const imageData = z
  .string("Choose an image")
  .max(11_200_000, "Images must be smaller than 8 MB")
  .regex(
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/,
    "Choose a JPEG, PNG, or WebP image",
  );
export const profilePicSchema = z.object({ profilePic: imageData });

export const messageSchema = z.object({
  text: z.string().trim().max(2000).default(""),
  image: imageData.optional(),
  clientMessageId: z.string().uuid().optional(),
  replyTo: objectId.optional(),
});
export const editMessageSchema = z.object({ text: z.string().trim().min(1).max(2000) });
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🎉", "✨", "🔥"];
export const reactionSchema = z.object({ emoji: z.enum(REACTIONS, "Choose a supported reaction") });
export const reportSchema = z.object({ reason: z.string().trim().min(4).max(500) });
export const blockSchema = z.object({ blocked: z.boolean() });
export const muteSchema = z.object({ muted: z.boolean() });

export const paginationSchema = z.object({
  cursor: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const searchSchema = z.object({
  q: z
    .string("Enter something to search for")
    .trim()
    .min(2, "Search must be between 2 and 80 characters")
    .max(80, "Search must be between 2 and 80 characters"),
});

export const typingSchema = z.object({ toUserId: objectId, isTyping: z.boolean() });
export const readSchema = z.object({ withUserId: objectId });

/** Returns the cleaned value, or throws a 400 with the first problem. */
export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  throw new HttpError(400, result.error.issues[0]?.message || "Invalid request", "INVALID_INPUT");
}
