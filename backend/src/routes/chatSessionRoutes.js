const express = require("express");
const router = express.Router();

const {
  getChatSessions,
  createChatSession,
  getChatSessionById,
  updateChatSession,
  deleteChatSession,
} = require("../controllers/chatSessionController");

const { protect } = require("../middlewares/authMiddleware");

// Semua endpoint membutuhkan autentikasi
router.use(protect);

// GET /api/ai/sessions
router.get("/", getChatSessions);

// POST /api/ai/sessions
router.post("/", createChatSession);

// GET /api/ai/sessions/:id
router.get("/:id", getChatSessionById);

// PATCH /api/ai/sessions/:id
router.patch("/:id", updateChatSession);

// DELETE /api/ai/sessions/:id
router.delete("/:id", deleteChatSession);

module.exports = router;
