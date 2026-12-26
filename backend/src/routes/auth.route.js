import express from "express";
import {
  login,
  logout,
  refresh,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signup,
  updateProfile,
  updateUserProfile,
  verifyEmail,
} from "../controllers/auth.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import {
  emailRequestLimiter,
  loginLimiters,
  sessionLimiter,
  signupLimiter,
  tokenLimiter,
} from "../lib/rateLimits.js";
import { arcjetProtection } from "../middleware/arcjet.middleware.js";

const router = express.Router();

router.use(arcjetProtection);
router.post("/signup", signupLimiter, asyncHandler(signup));
router.post("/login", loginLimiters, asyncHandler(login));
router.post("/refresh", sessionLimiter, asyncHandler(refresh));
router.post("/verify-email", tokenLimiter, asyncHandler(verifyEmail));
router.post("/resend-verification", emailRequestLimiter, asyncHandler(resendVerification));
router.post("/forgot-password", emailRequestLimiter, asyncHandler(requestPasswordReset));
router.post("/reset-password", tokenLimiter, asyncHandler(resetPassword));
router.post("/logout", asyncHandler(logout));
router.put("/update-profile", protectRoute, asyncHandler(updateProfile));
router.patch("/update-user-profile", protectRoute, asyncHandler(updateUserProfile));
router.get("/check", protectRoute, (req, res) => res.status(200).json(req.user));

export default router;
