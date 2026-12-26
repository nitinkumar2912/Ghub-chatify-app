import express from "express";
import {
  getAllContacts,
  getBlockedContacts,
  getChatPartners,
  getMessageByUserId,
  deleteMessage,
  editMessage,
  reportUser,
  searchMessages,
  setUserBlocked,
  setUserMuted,
  sendMessage,
  togglePin,
  toggleReaction,
} from "../controllers/message.controler.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import { messageLimiter } from "../lib/rateLimits.js";
import { arcjetProtection } from "../middleware/arcjet.middleware.js";

const router = express.Router();

router.use(arcjetProtection, protectRoute, messageLimiter);
router.get("/contacts", asyncHandler(getAllContacts));
router.get("/contacts/blocked", asyncHandler(getBlockedContacts));
router.get("/chats", asyncHandler(getChatPartners));
router.get("/search", asyncHandler(searchMessages));
router.post("/contacts/:id/block", asyncHandler(setUserBlocked));
router.post("/contacts/:id/mute", asyncHandler(setUserMuted));
router.post("/contacts/:id/report", asyncHandler(reportUser));
router.patch("/:messageId", asyncHandler(editMessage));
router.delete("/:messageId", asyncHandler(deleteMessage));
router.post("/:messageId/reactions", asyncHandler(toggleReaction));
router.post("/:messageId/pin", asyncHandler(togglePin));
router.get("/:id", asyncHandler(getMessageByUserId));
router.post("/send/:id", asyncHandler(sendMessage));

export default router;
