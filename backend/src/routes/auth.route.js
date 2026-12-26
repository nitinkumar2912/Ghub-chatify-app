import express from "express";
import {
  changePassword,
  getSession,
  login,
  logout,
  logoutEverywhere,
  refresh,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signup,
  updateProfile,
  updateProfilePic,
  verifyEmail,
} from "../controllers/auth.controller.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import {
  emailRequestLimiter,
  loginLimiters,
  sessionLimiter,
  signupLimiter,
  tokenLimiter,
} from "../lib/rateLimits.js";
import { arcjetProtection } from "../middleware/arcjet.middleware.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { imageBody, jsonBody } from "../middleware/body.middleware.js";

const router = express.Router();
router.use(arcjetProtection);

// The larger image body is only read after we know who is sending it.
router.put("/update-profile", protectRoute, imageBody, asyncHandler(updateProfilePic));

router.use(jsonBody);
router.post("/session", sessionLimiter, asyncHandler(getSession));
router.post("/refresh", sessionLimiter, asyncHandler(refresh));
router.post("/signup", signupLimiter, asyncHandler(signup));
router.post("/login", loginLimiters, asyncHandler(login));
router.post("/logout", asyncHandler(logout));
router.post("/verify-email", tokenLimiter, asyncHandler(verifyEmail));
router.post("/resend-verification", emailRequestLimiter, asyncHandler(resendVerification));
router.post("/forgot-password", emailRequestLimiter, asyncHandler(requestPasswordReset));
router.post("/reset-password", tokenLimiter, asyncHandler(resetPassword));
router.post("/change-password", protectRoute, tokenLimiter, asyncHandler(changePassword));
router.post("/logout-all", protectRoute, asyncHandler(logoutEverywhere));
router.patch("/update-user-profile", protectRoute, asyncHandler(updateProfile));

export default router;
