import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxLength: 60,
    },
    password: {
      type: String,
      required: true,
    },
    emailVerified: { type: Boolean, default: true },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, select: false },
    verificationSentAt: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    passwordResetSentAt: { type: Date, select: false },
    profilePic: {
      type: String,
      default: "",
    },
    bio: { type: String, default: "", maxLength: 200, trim: true },
    username: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      maxLength: 30,
    },
    lastSeen: { type: Date, default: Date.now },
    notificationPrefs: {
      sound: { type: Boolean, default: true },
      desktop: { type: Boolean, default: false },
      messagePreview: { type: Boolean, default: true },
    },
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    mutedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }, //createdAt & updatedAt
);

userSchema.index({ fullName: 1 });
userSchema.index({ emailVerificationTokenHash: 1 }, { sparse: true });
userSchema.index({ passwordResetTokenHash: 1 }, { sparse: true });
userSchema.index({ blockedUsers: 1 });

const User = mongoose.model("User", userSchema);

export default User;
