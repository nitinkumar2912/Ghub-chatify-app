import express from "express";
import {
  deleteMessage,
  editMessage,
  getChats,
  getMessages,
  getPinnedMessages,
  searchMessages,
  sendMessage,
  togglePin,
  toggleReaction,
} from "../controllers/message.controller.js";
import {
  findPeople,
  getBlockedPeople,
  getPerson,
  reportUser,
  setUserBlocked,
  setUserMuted,
} from "../controllers/people.controller.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import { messageLimiter } from "../lib/rateLimits.js";
import { arcjetProtection } from "../middleware/arcjet.middleware.js";
import { protectRoute } from "../middleware/auth.middleware.js";
import { imageBody, jsonBody } from "../middleware/body.middleware.js";

const router = express.Router();
router.use(arcjetProtection, protectRoute, messageLimiter);

router.post("/send/:id", imageBody, asyncHandler(sendMessage));

router.use(jsonBody);
router.get("/chats", asyncHandler(getChats));
router.get("/search", asyncHandler(searchMessages));
router.get("/people", asyncHandler(findPeople));
router.get("/people/blocked", asyncHandler(getBlockedPeople));
router.get("/people/:id", asyncHandler(getPerson));
router.post("/people/:id/block", asyncHandler(setUserBlocked));
router.post("/people/:id/mute", asyncHandler(setUserMuted));
router.post("/people/:id/report", asyncHandler(reportUser));
router.patch("/:messageId", asyncHandler(editMessage));
router.delete("/:messageId", asyncHandler(deleteMessage));
router.post("/:messageId/reactions", asyncHandler(toggleReaction));
router.post("/:messageId/pin", asyncHandler(togglePin));
router.get("/:id", asyncHandler(getMessages));
router.get("/:id/pinned", asyncHandler(getPinnedMessages));

export default router;
